package fzgtnh.tinkersdryingdump;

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
import java.util.List;
import java.util.logging.Level;
import java.util.logging.Logger;

@Mod(modid = "fzgtnhtinkersdryingdump", name = "FZGTNH Tinkers Drying Rack Exporter",
     version = "1.0.0", acceptedMinecraftVersions = "[1.7.10]", acceptableRemoteVersions = "*",
     dependencies = "required-after:TConstruct")
public final class TinkersDryingExporter {
    private static final Logger LOG = Logger.getLogger("FZGTNH Drying Rack Export");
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
            LOG.log(Level.SEVERE, "Could not export Tinkers drying rack recipes", error);
        }
    }

    private static void export() throws Exception {
        Class<?> registry = Class.forName("tconstruct.library.crafting.DryingRackRecipes");
        List<?> recipes = (List<?>) registry.getField("recipes").get(null);
        if (recipes.isEmpty()) throw new IllegalStateException("Drying rack registry is empty");

        // Keep registration order because the rack uses the first matching entry.
        JsonArray rows = new JsonArray();
        for (Object recipe : recipes) {
            JsonObject row = new JsonObject();
            row.add("input", itemStack(field(recipe, "input")));
            row.add("output", itemStack(field(recipe, "result")));
            row.addProperty("durationTicks", (Number) field(recipe, "time"));
            rows.add(row);
        }
        JsonObject root = new JsonObject();
        root.addProperty("schemaVersion", 1);
        root.addProperty("tconstructVersion", Loader.instance().getIndexedModList().get("TConstruct").getVersion());
        root.add("recipes", rows);

        Path dumps = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps");
        Files.createDirectories(dumps);
        Path file = dumps.resolve("fzgtnh-tinkers-drying-rack.json");
        Path temp = Files.createTempFile(dumps, "fzgtnh-drying-", ".tmp");
        try {
            try (Writer out = Files.newBufferedWriter(temp, StandardCharsets.UTF_8)) {
                new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(root, out);
            }
            Files.move(temp, file, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
        LOG.info("Exported " + rows.size() + " Tinkers drying rack recipes to " + file);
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
        if (id == null) throw new IllegalStateException("Unregistered drying rack item");
        JsonObject row = new JsonObject();
        row.addProperty("id", id.toString());
        row.addProperty("meta", meta);
        row.addProperty("amount", amount);
        return row;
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
