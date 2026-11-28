package fzgtnh.tinkersdump;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import cpw.mods.fml.common.FMLCommonHandler;
import cpw.mods.fml.common.Loader;
import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;
import cpw.mods.fml.relauncher.Side;
import java.io.Writer;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.logging.Level;
import java.util.logging.Logger;

@Mod(modid = "fzgtnhtinkerssmelterydump", name = "FZGTNH Tinkers Smeltery Exporter",
     version = "1.0.0", acceptedMinecraftVersions = "[1.7.10]", acceptableRemoteVersions = "*",
     dependencies = "required-after:TConstruct")
public final class TinkersSmelteryExporter {
    private static final Logger LOG = Logger.getLogger("FZGTNH Smeltery Export");
    private boolean attempted;

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        if (FMLCommonHandler.instance().getSide() == Side.CLIENT) {
            FMLCommonHandler.instance().bus().register(this);
        }
    }

    @SubscribeEvent
    public void onPlayerTick(TickEvent.PlayerTickEvent event) {
        if (attempted || event.side != Side.CLIENT || event.phase != TickEvent.Phase.END) return;
        attempted = true;
        try {
            export();
        } catch (Exception | LinkageError error) {
            LOG.log(Level.SEVERE, "Could not export Tinkers smeltery recipes", error);
        }
    }

    private static void export() throws Exception {
        Class<?> smeltery = Class.forName("tconstruct.library.crafting.Smeltery");
        Class<?> registry = Class.forName("tconstruct.library.TConstructRegistry");
        Map<?, ?> melting = (Map<?, ?>) smeltery.getMethod("getSmeltingList").invoke(null);
        Map<?, ?> temperatures = (Map<?, ?>) smeltery.getMethod("getTemperatureList").invoke(null);
        Object instance = smeltery.getField("instance").get(null);
        Field fuelField = smeltery.getDeclaredField("smelteryFuels");
        fuelField.setAccessible(true);

        List<JsonObject> melts = new ArrayList<>();
        for (Map.Entry<?, ?> entry : melting.entrySet()) {
            Object source = entry.getKey();
            Number temperature = (Number) temperatures.get(source);
            if (temperature == null) throw new IllegalStateException("Missing registered melting temperature");
            JsonObject row = new JsonObject();
            row.add("input", item(field(source, "item"), (Number) field(source, "meta"), 1));
            row.add("output", fluid(entry.getValue()));
            row.addProperty("temperature", temperature);
            melts.add(row);
        }
        melts.sort(Comparator.comparing((JsonObject o) -> o.getAsJsonObject("input").get("id").getAsString())
            .thenComparingInt(o -> o.getAsJsonObject("input").get("meta").getAsInt()));

        Map<?, ?> fuels = (Map<?, ?>) fuelField.get(instance);
        Class<?> fluidType = Class.forName("net.minecraftforge.fluids.Fluid");
        Method fuelPower = smeltery.getMethod("getFuelPower", fluidType);
        Method fuelDuration = smeltery.getMethod("getFuelDuration", fluidType);
        List<JsonObject> fuelRows = new ArrayList<>();
        for (Object fuel : fuels.keySet()) {
            JsonObject row = new JsonObject();
            row.addProperty("id", fluidName(fuel));
            row.addProperty("power", (Number) fuelPower.invoke(null, fuel));
            row.addProperty("duration", (Number) fuelDuration.invoke(null, fuel));
            fuelRows.add(row);
        }
        fuelRows.sort(Comparator.comparing(o -> o.get("id").getAsString()));

        JsonArray alloys = new JsonArray();
        for (Object alloy : (List<?>) smeltery.getMethod("getAlloyList").invoke(null)) {
            JsonObject row = new JsonObject();
            row.add("output", fluid(field(alloy, "result")));
            JsonArray inputs = new JsonArray();
            for (Object stack : (List<?>) field(alloy, "mixers")) inputs.add(fluid(stack));
            row.add("inputs", inputs);
            alloys.add(row);
        }
        JsonArray table = casting(registry.getMethod("getTableCasting").invoke(null));
        JsonArray basin = casting(registry.getMethod("getBasinCasting").invoke(null));
        if (melts.isEmpty() || fuelRows.isEmpty() || table.size() == 0 || basin.size() == 0 || alloys.size() == 0) {
            throw new IllegalStateException("Smeltery registration was incomplete");
        }

        JsonObject root = new JsonObject();
        root.addProperty("schemaVersion", 1);
        root.addProperty("tconstructVersion", Loader.instance().getIndexedModList().get("TConstruct").getVersion());
        root.addProperty("fluidUnit", "L");
        root.add("fuels", array(fuelRows));
        root.add("melting", array(melts));
        root.add("alloys", alloys);
        root.add("tableCasting", table);
        root.add("basinCasting", basin);

        Path dumps = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps");
        Files.createDirectories(dumps);
        Path file = dumps.resolve("fzgtnh-tinkers-smeltery.json");
        Path temp = Files.createTempFile(dumps, "fzgtnh-smeltery-", ".tmp");
        try {
            try (Writer out = Files.newBufferedWriter(temp, StandardCharsets.UTF_8)) {
                new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(root, out);
            }
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
        LOG.info("Exported Tinkers smeltery registrations to " + file);
    }

    private static JsonArray casting(Object registry) throws Exception {
        JsonArray rows = new JsonArray();
        for (Object recipe : (List<?>) registry.getClass().getMethod("getCastingRecipes").invoke(registry)) {
            JsonObject row = new JsonObject();
            row.add("fluid", fluid(field(recipe, "castingMetal")));
            row.add("output", itemStack(field(recipe, "output")));
            Object cast = field(recipe, "cast");
            if (cast != null) row.add("cast", itemStack(cast));
            row.addProperty("consumeCast", (Boolean) field(recipe, "consumeCast"));
            row.addProperty("ignoreNBT", (Boolean) field(recipe, "ignoreNBT"));
            row.addProperty("coolTicks", (Number) field(recipe, "coolTime"));
            rows.add(row);
        }
        return rows;
    }

    private static JsonObject itemStack(Object stack) throws Exception {
        Class<?> type = stack.getClass();
        JsonObject row = item(method(type, "func_77973_b", "getItem").invoke(stack),
            (Number) method(type, "func_77960_j", "getItemDamage").invoke(stack),
            (Number) stackField(type, "field_77994_a", "stackSize").get(stack));
        Object nbt = method(type, "func_77978_p", "getTagCompound").invoke(stack);
        if (nbt != null) row.addProperty("nbt", nbt.toString());
        return row;
    }

    private static JsonObject item(Object item, Number meta, Number amount) throws Exception {
        Class<?> registry = Class.forName("cpw.mods.fml.common.registry.GameRegistry");
        Object id = registry.getMethod("findUniqueIdentifierFor", Class.forName("net.minecraft.item.Item"))
            .invoke(null, item);
        if (id == null) throw new IllegalStateException("Unregistered smeltery item");
        JsonObject row = new JsonObject();
        row.addProperty("id", id.toString());
        row.addProperty("meta", meta);
        row.addProperty("amount", amount);
        return row;
    }

    private static String fluidName(Object fluid) throws Exception {
        if (fluid == null) throw new IllegalStateException("Unregistered smeltery fluid");
        return (String) fluid.getClass().getMethod("getName").invoke(fluid);
    }

    private static JsonObject fluid(Object stack) throws Exception {
        JsonObject row = new JsonObject();
        row.addProperty("id", fluidName(stack.getClass().getMethod("getFluid").invoke(stack)));
        row.addProperty("amount", (Number) field(stack, "amount"));
        Object tag = field(stack, "tag");
        if (tag != null) row.addProperty("nbt", tag.toString());
        return row;
    }

    private static JsonArray array(List<JsonObject> records) {
        JsonArray result = new JsonArray();
        for (JsonObject row : records) result.add(row);
        return result;
    }

    private static Object field(Object object, String name) throws Exception {
        return object.getClass().getField(name).get(object);
    }

    private static Field stackField(Class<?> type, String runtimeName, String devName) throws Exception {
        try { return type.getField(runtimeName); }
        catch (NoSuchFieldException ignored) { return type.getField(devName); }
    }

    private static Method method(Class<?> type, String runtimeName, String devName) throws Exception {
        try { return type.getMethod(runtimeName); }
        catch (NoSuchMethodException ignored) { return type.getMethod(devName); }
    }
}
