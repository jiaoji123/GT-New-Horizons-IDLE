package fzgtnh.nasadump;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonNull;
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
import java.util.Map;
import java.util.TreeMap;

@Mod(modid = "fzgtnhnasaworkbenchdump", name = "FZGTNH NASA Workbench Exporter",
    version = "1.0.0", acceptedMinecraftVersions = "[1.7.10]",
    acceptableRemoteVersions = "*", dependencies = "required-after:GalacticraftCore;after:GalaxySpace")
public final class NasaWorkbenchExporter {
    private static final String API = "micdoodle8.mods.galacticraft.api.";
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
            JsonObject root = new JsonObject();
            root.addProperty("schemaVersion", 1);
            root.add("schematicPages", pages());
            JsonObject recipeGroups = new JsonObject();
            Class<?> galacticraft = Class.forName(API + "GalacticraftRegistry");
            recipeGroups.add("galacticraft", recipes(galacticraft, 3, true));
            try {
                Class<?> galaxySpace = Class.forName("galaxyspace.core.recipe.RocketRecipes");
                recipeGroups.add("galaxyspace", recipes(galaxySpace, 8, false));
            } catch (ClassNotFoundException ignored) {
                // Some Galacticraft instances do not have GalaxySpace.
            }
            root.add("recipes", recipeGroups);
            Path directory = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps");
            Files.createDirectories(directory);
            Path out = directory.resolve("fzgtnh-nasa-workbench.json");
            try (Writer writer = Files.newBufferedWriter(out, StandardCharsets.UTF_8)) {
                new GsonBuilder().serializeNulls().setPrettyPrinting().create().toJson(root, writer);
            }
            FMLLog.info("FZGTNH NASA workbench export complete: %s", out);
        } catch (Exception | LinkageError error) {
            FMLLog.severe("FZGTNH NASA workbench export failed: %s", error);
        }
    }

    private static JsonArray pages() throws Exception {
        Class<?> registry = Class.forName(API + "recipe.SchematicRegistry");
        Class<?> type = Class.forName(API + "recipe.ISchematicPage");
        JsonArray result = new JsonArray();
        for (Object page : (Iterable<?>) registry.getField("schematicRecipes").get(null)) {
            JsonObject row = new JsonObject();
            row.addProperty("class", page.getClass().getName());
            row.addProperty("pageId", ((Number) type.getMethod("getPageID").invoke(page)).intValue());
            row.addProperty("guiId", ((Number) type.getMethod("getGuiID").invoke(page)).intValue());
            Object required = type.getMethod("getRequiredItem").invoke(page);
            row.add("requiredItem", required == null ? JsonNull.INSTANCE : stack(required));
            result.add(row);
        }
        return result;
    }

    private static JsonObject recipes(Class<?> registry, int tiers, boolean includeOther) throws Exception {
        JsonObject result = new JsonObject();
        for (int tier = 1; tier <= tiers; tier++)
            result.add("rocketT" + tier, recipeList(registry, "getRocketT" + tier + "Recipes"));
        if (includeOther) {
            result.add("cargoRocket", recipeList(registry, "getCargoRocketRecipes"));
            result.add("moonBuggy", recipeList(registry, "getBuggyBenchRecipes"));
            result.add("astroMiner", recipeList(registry, "getAstroMinerRecipes"));
        }
        return result;
    }

    private static JsonArray recipeList(Class<?> registry, String getter) throws Exception {
        Class<?> type = Class.forName(API + "recipe.INasaWorkbenchRecipe");
        Method input = type.getMethod("getRecipeInput"), output = type.getMethod("getRecipeOutput");
        JsonArray result = new JsonArray();
        for (Object recipe : (Iterable<?>) registry.getMethod(getter).invoke(null)) {
            JsonObject row = new JsonObject();
            row.add("output", stack(output.invoke(recipe)));
            JsonObject slots = new JsonObject();
            for (Map.Entry<?, ?> slot : new TreeMap<>((Map<?, ?>) input.invoke(recipe)).entrySet())
                slots.add(String.valueOf(slot.getKey()), slot.getValue() == null ? JsonNull.INSTANCE : stack(slot.getValue()));
            row.add("slots", slots);
            result.add(row);
        }
        return result;
    }

    private static JsonObject stack(Object value) throws Exception {
        Class<?> type = value.getClass();
        Object item = method(type, "func_77973_b", "getItem").invoke(value);
        Class<?> registry = Class.forName("cpw.mods.fml.common.registry.GameRegistry");
        Object id = registry.getMethod("findUniqueIdentifierFor", Class.forName("net.minecraft.item.Item")).invoke(null, item);
        JsonObject result = new JsonObject();
        result.addProperty("id", id.toString());
        result.addProperty("meta", ((Number) method(type, "func_77960_j", "getItemDamage").invoke(value)).intValue());
        try {
            result.addProperty("amount", type.getField("field_77994_a").getInt(value));
        } catch (NoSuchFieldException fallback) {
            result.addProperty("amount", type.getField("stackSize").getInt(value));
        }
        Object tag = method(type, "func_77978_p", "getTagCompound").invoke(value);
        if (tag != null) result.addProperty("snbt", tag.toString());
        return result;
    }

    private static Method method(Class<?> type, String srg, String named) throws NoSuchMethodException {
        try {
            return type.getMethod(srg);
        } catch (NoSuchMethodException fallback) {
            return type.getMethod(named);
        }
    }
}
