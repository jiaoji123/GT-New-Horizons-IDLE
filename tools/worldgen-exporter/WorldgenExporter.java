package fzgtnh.worldgendump;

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
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Collection;
import java.util.List;
import java.util.Map;

@Mod(modid = "fzgtnhworldgendump", name = "FZGTNH World Generation Exporter",
    version = "1.0.0", acceptedMinecraftVersions = "[1.7.10]",
    acceptableRemoteVersions = "*", dependencies = "required-after:gregtech;required-after:NotEnoughItems")
public final class WorldgenExporter {
    private static final String UTIL = "gtneioreplugin.util.";
    private static final String HANDLER = "gtneioreplugin.plugin.gregtech5.PluginGT5";
    private boolean done;
    private int readyTicks;

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        if (FMLCommonHandler.instance().getSide() == Side.CLIENT) FMLCommonHandler.instance().bus().register(this);
    }

    @SubscribeEvent
    public void tick(TickEvent.PlayerTickEvent event) {
        if (done || event.side != Side.CLIENT || event.phase != TickEvent.Phase.END) return;
        try {
            Object items = Class.forName("codechicken.nei.ItemList").getField("items").get(null);
            if (!(items instanceof List) || ((List<?>) items).isEmpty()) return;
            if (++readyTicks < 20) return;
            done = true;
            Path file = export();
            FMLLog.info("FZGTNH world generation export complete: %s", file);
            announce("FZGTNH 世界生成数据已导出：" + file.getFileName());
        } catch (Exception | LinkageError error) {
            done = true;
            FMLLog.severe("FZGTNH world generation export failed: %s", error);
            announce("FZGTNH 世界生成数据导出失败，请查看日志");
        }
    }

    private static void announce(String message) {
        try {
            Class<?> mcType = Class.forName("net.minecraft.client.Minecraft");
            Object mc = method(mcType, "func_71410_x", "getMinecraft").invoke(null);
            Object player = mcType.getField("field_71439_g").get(mc);
            Object text = Class.forName("net.minecraft.util.ChatComponentText").getConstructor(String.class).newInstance(message);
            method(player.getClass(), "func_145747_a", "addChatMessage",
                Class.forName("net.minecraft.util.IChatComponent")).invoke(player, text);
        } catch (Exception | LinkageError ignored) {
            // The Forge log carries the status if chat is unavailable.
        }
    }

    private static Path export() throws Exception {
        JsonObject result = new JsonObject();
        result.addProperty("schemaVersion", 1);
        result.addProperty("gregtechVersion", Loader.instance().getIndexedModList().get("gregtech").getVersion());
        JsonArray veins = new JsonArray();
        for (Object cached : recipes("VeinStat")) {
            Object vein = field(cached, "oreVein");
            JsonObject row = new JsonObject();
            row.addProperty("id", (String) field(vein, "veinName"));
            row.addProperty("name", (String) vein.getClass().getMethod("getLocalizedName").invoke(vein));
            number(row, vein, "randomWeight", "weight");
            number(row, vein, "size", "size");
            number(row, vein, "density", "density");
            row.addProperty("height", (String) field(vein, "worldGenHeightRange"));
            row.add("heightByDimension", new GsonBuilder().create().toJsonTree(field(vein, "dimWorldGenHeightRange")));
            JsonArray layers = new JsonArray();
            for (String layer : new String[]{"Primary", "Secondary", "Between", "Sporadic"}) {
                layers.add(items(field(cached, "positionedStack" + layer)));
            }
            row.add("layers", layers);
            row.add("dimensions", dimensions(field(vein, "allowedDimWithOrigNames")));
            row.add("dimensionIcons", icons(cached));
            veins.add(row);
        }
        JsonArray poorOres = new JsonArray();
        for (Object cached : recipes("SmallOreStat")) {
            Object ore = field(cached, "oreSmall");
            JsonObject row = new JsonObject();
            row.addProperty("id", (String) field(ore, "oreGenName"));
            row.addProperty("height", (String) field(ore, "worldGenHeightRange"));
            number(row, ore, "amountPerChunk", "amountPerChunk");
            row.add("ores", items(field(cached, "positionedStackOreSmall")));
            JsonArray drops = new JsonArray();
            for (Object drop : (Collection<?>) field(cached, "positionedDropStackList")) {
                for (com.google.gson.JsonElement entry : items(drop)) drops.add(entry);
            }
            row.add("drops", drops);
            row.add("dimensions", dimensions(field(ore, "allowedDimWithOrigNames")));
            row.add("dimensionIcons", icons(cached));
            poorOres.add(row);
        }
        JsonArray fluids = new JsonArray();
        Map<?, ?> entries = (Map<?, ?>) Class.forName(UTIL + "GT5UndergroundFluidHelper").getMethod("getAllEntries").invoke(null);
        Class<?> registry = Class.forName("net.minecraftforge.fluids.FluidRegistry");
        Class<?> fluidType = Class.forName("net.minecraftforge.fluids.Fluid");
        Class<?> stackType = Class.forName("net.minecraftforge.fluids.FluidStack");
        for (Map.Entry<?, ?> entry : entries.entrySet()) {
            String id = entry.getKey().toString();
            Object fluid = registry.getMethod("getFluid", String.class).invoke(null, id);
            if (fluid == null) continue;
            Object stack = stackType.getConstructor(fluidType, int.class).newInstance(fluid, 1000);
            JsonObject row = new JsonObject();
            row.addProperty("id", id);
            row.addProperty("name", (String) stackType.getMethod("getLocalizedName").invoke(stack));
            JsonArray deposits = new JsonArray();
            for (Object deposit : (Collection<?>) entry.getValue()) {
                JsonObject occurrence = new JsonObject();
                occurrence.addProperty("dimension", (String) field(deposit, "dimension"));
                number(occurrence, deposit, "chance", "chance");
                number(occurrence, deposit, "minAmount", "min");
                number(occurrence, deposit, "maxAmount", "max");
                deposits.add(occurrence);
            }
            row.add("deposits", deposits);
            fluids.add(row);
        }
        if (veins.size() == 0 || poorOres.size() == 0 || fluids.size() == 0)
            throw new IllegalStateException("One or more NEI world generation registries are empty");
        result.add("veins", veins);
        result.add("poorOres", poorOres);
        result.add("fluids", fluids);
        Path folder = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps");
        Files.createDirectories(folder);
        Path target = folder.resolve("fzgtnh-worldgen-nei.json");
        Path temp = Files.createTempFile(folder, "worldgen-", ".tmp");
        try {
            try (Writer writer = Files.newBufferedWriter(temp, StandardCharsets.UTF_8)) {
                new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(result, writer);
            }
            Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
        return target;
    }

    private static Collection<?> recipes(String kind) throws Exception {
        Class<?> type = Class.forName(HANDLER + kind);
        Object handler = type.getConstructor().newInstance();
        Object output = type.getMethod("getOutputId").invoke(handler);
        type.getMethod("loadCraftingRecipes", String.class, Object[].class).invoke(handler, output, new Object[0]);
        return (Collection<?>) type.getField("arecipes").get(handler);
    }

    private static JsonArray dimensions(Object names) {
        return new GsonBuilder().create().toJsonTree(names).getAsJsonArray();
    }

    private static JsonArray icons(Object cached) throws Exception {
        JsonArray result = new JsonArray();
        for (Object icon : (Collection<?>) field(cached, "dimensionDisplayItems")) {
            JsonArray stacks = items(icon);
            if (stacks.size() > 0) result.add(stacks.get(0));
        }
        return result;
    }

    private static JsonArray items(Object positioned) throws Exception {
        JsonArray result = new JsonArray();
        if (positioned == null) return result;
        Object[] stacks = (Object[]) positioned.getClass().getField("items").get(positioned);
        if (stacks == null) return result;
        for (Object stack : stacks) {
            if (stack == null) continue;
            Class<?> type = stack.getClass();
            Object item = method(type, "func_77973_b", "getItem").invoke(stack);
            if (item == null) continue;
            Object id = Class.forName("cpw.mods.fml.common.registry.GameRegistry").getMethod("findUniqueIdentifierFor",
                Class.forName("net.minecraft.item.Item")).invoke(null, item);
            if (id == null) continue;
            int meta = ((Number) method(type, "func_77960_j", "getItemDamage").invoke(stack)).intValue();
            JsonObject resultItem = new JsonObject();
            resultItem.addProperty("id", id.toString() + (meta == 0 ? "" : "@" + meta));
            resultItem.addProperty("name", (String) method(type, "func_82833_r", "getDisplayName").invoke(stack));
            result.add(resultItem);
        }
        return result;
    }

    private static void number(JsonObject row, Object source, String key, String output) throws Exception {
        row.addProperty(output, (Number) field(source, key));
    }

    private static Object field(Object target, String name) throws Exception {
        Field field = target.getClass().getDeclaredField(name);
        field.setAccessible(true);
        return field.get(target);
    }

    private static Method method(Class<?> type, String runtime, String dev, Class<?>... inputs) throws Exception {
        try { return type.getMethod(runtime, inputs); }
        catch (NoSuchMethodException ignored) { return type.getMethod(dev, inputs); }
    }
}
