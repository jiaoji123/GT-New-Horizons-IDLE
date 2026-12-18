package fzgtnh.fueldump;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import cpw.mods.fml.common.FMLCommonHandler;
import cpw.mods.fml.common.FMLLog;
import cpw.mods.fml.common.Loader;
import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;
import cpw.mods.fml.relauncher.Side;
import java.io.Writer;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Collection;
import java.util.Map;
import java.util.TreeMap;

@Mod(modid = "fzgtnhfuelregistrydump", name = "FZGTNH Fuel Registry Exporter",
    version = "1.1.0", acceptedMinecraftVersions = "[1.7.10]",
    acceptableRemoteVersions = "*", dependencies = "required-after:gregtech")
public final class FuelRegistryExporter {
    private int ticks;
    private boolean done;

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        if (FMLCommonHandler.instance().getSide() == Side.CLIENT) FMLCommonHandler.instance().bus().register(this);
    }

    @SubscribeEvent
    public void tick(TickEvent.PlayerTickEvent event) {
        if (done || event.side != Side.CLIENT || event.phase != TickEvent.Phase.END || ++ticks < 20) return;
        done = true;
        try {
            Class<?> maps = Class.forName("gregtech.api.recipe.RecipeMaps");
            JsonObject root = new JsonObject();
            for (String key : new String[] {"dieselFuels", "semiFluidFuels", "hotFuels", "magicFuels", "rtgFuels",
                "smallNaquadahReactorFuels", "largeNaquadahReactorFuels", "hugeNaquadahReactorFuels",
                "extremeNaquadahReactorFuels", "ultraHugeNaquadahReactorFuels"})
                root.add(key, readMap(maps.getField(key).get(null)));
            Path dir = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps");
            Files.createDirectories(dir);
            Path out = dir.resolve("fzgtnh-fuel-registry.json");
            try (Writer writer = Files.newBufferedWriter(out, StandardCharsets.UTF_8)) {
                new GsonBuilder().setPrettyPrinting().create().toJson(root, writer);
            }
            FMLLog.info("FZGTNH fuel export complete: %s", out);
        } catch (Exception | LinkageError error) {
            FMLLog.severe("FZGTNH fuel export failed: %s", error);
        }
    }

    @SuppressWarnings("unchecked")
    private static JsonObject readMap(Object map) throws Exception {
        JsonObject group = new JsonObject();
        Object backend = map.getClass().getMethod("getBackend").invoke(map);
        Class<?> fluidClass = Class.forName("net.minecraftforge.fluids.Fluid");
        Method find = backend.getClass().getMethod("findFuel", fluidClass);
        Class<?> registry = Class.forName("net.minecraftforge.fluids.FluidRegistry");
        Map<String, Object> fluids = (Map<String, Object>) registry.getMethod("getRegisteredFluids").invoke(null);
        JsonObject liquidRows = new JsonObject();
        for (Map.Entry<String, Object> entry : new TreeMap<>(fluids).entrySet()) {
            Object recipe = find.invoke(backend, entry.getValue());
            if (recipe != null) liquidRows.addProperty(entry.getKey(), recipe.getClass().getField("mSpecialValue").getInt(recipe));
        }
        group.add("fluids", liquidRows);
        Collection<?> recipes = (Collection<?>) map.getClass().getMethod("getAllRecipes").invoke(map);
        JsonArray rows = new JsonArray();
        for (Object recipe : recipes) {
            JsonObject row = new JsonObject();
            row.addProperty("specialValue", recipe.getClass().getField("mSpecialValue").getInt(recipe));
            row.addProperty("eut", recipe.getClass().getField("mEUt").getInt(recipe));
            row.addProperty("duration", recipe.getClass().getField("mDuration").getInt(recipe));
            row.add("inputs", stacks((Object[]) recipe.getClass().getField("mInputs").get(recipe)));
            row.add("outputs", stacks((Object[]) recipe.getClass().getField("mOutputs").get(recipe)));
            rows.add(row);
        }
        group.add("recipes", rows);
        return group;
    }

    private static JsonArray stacks(Object[] input) throws Exception {
        JsonArray result = new JsonArray();
        if (input == null) return result;
        Class<?> gameRegistry = Class.forName("cpw.mods.fml.common.registry.GameRegistry");
        Method ident = gameRegistry.getMethod("findUniqueIdentifierFor", Class.forName("net.minecraft.item.Item"));
        for (Object stack : input) {
            if (stack == null) continue;
            Object item = method(stack.getClass(), "func_77973_b", "getItem").invoke(stack);
            if (item == null) continue;
            Object id = ident.invoke(null, item);
            if (id == null) continue;
            int meta = ((Number) method(stack.getClass(), "func_77960_j", "getItemDamage").invoke(stack)).intValue();
            JsonObject row = new JsonObject();
            row.addProperty("id", id.toString() + (meta == 0 ? "" : "@" + meta));
            row.addProperty("amount", stack.getClass().getField("field_77994_a").getInt(stack));
            Object tag = method(stack.getClass(), "func_77978_p", "getTagCompound").invoke(stack);
            if (tag != null) row.addProperty("nbt", tag.toString());
            result.add(row);
        }
        return result;
    }

    private static Method method(Class<?> type, String runtime, String dev) throws NoSuchMethodException {
        try { return type.getMethod(runtime); }
        catch (NoSuchMethodException ignored) { return type.getMethod(dev); }
    }
}
