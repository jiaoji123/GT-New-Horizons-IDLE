package fzgtnh.itemtooltipdump;

import com.google.gson.Gson;
import com.google.gson.GsonBuilder;
import com.google.gson.JsonObject;
import com.google.gson.stream.JsonWriter;
import cpw.mods.fml.common.FMLCommonHandler;
import cpw.mods.fml.common.FMLLog;
import cpw.mods.fml.common.Loader;
import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;
import cpw.mods.fml.relauncher.Side;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.InvocationTargetException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;

@Mod(modid = "fzgtnhitemtooltipdump", name = "FZGTNH Item Tooltip Exporter",
     version = "1.0.1", acceptedMinecraftVersions = "[1.7.10]",
     acceptableRemoteVersions = "*", dependencies = "required-after:NotEnoughItems")
public final class ItemTooltipExporter {
    private static final Gson GSON = new GsonBuilder().disableHtmlEscaping().create();
    private Access access;
    private Job job;
    private boolean keyWasDown;
    private boolean unavailable;
    private boolean autoStarted;
    private Object lastItemList;
    private int readyTicks;

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        if (FMLCommonHandler.instance().getSide() == Side.CLIENT) {
            FMLCommonHandler.instance().bus().register(this);
        }
    }

    @SubscribeEvent
    public void onClientTick(TickEvent.ClientTickEvent event) {
        if (event.phase != TickEvent.Phase.END || unavailable) return;
        try {
            if (access == null) access = new Access();
        } catch (Exception | LinkageError error) {
            unavailable = true;
            FMLLog.severe("FZGTNH item tooltip exporter initialization failed: %s", error);
            return;
        }
        try {
            boolean pressed = access.down(access.f8);
            boolean start = pressed && !keyWasDown;
            keyWasDown = pressed;
            Object minecraft = access.minecraft.invoke(null);
            Object player = access.player.get(minecraft);
            if (player == null) return;
            int modifiers = access.modifiers();
            List<?> items = (List<?>) access.items.get(null);
            if (!autoStarted) {
                readyTicks = items != null && !items.isEmpty() && items == lastItemList ? readyTicks + 1 : 0;
                lastItemList = items;
            }
            if (start && job != null) {
                abort();
                access.status(player, "已取消导出物品提示");
                return;
            }
            if (start || (!autoStarted && readyTicks >= 20 && modifiers == 0)) {
                if (items == null || items.isEmpty()) {
                    access.status(player, "NEI 物品列表尚未加载，请打开背包等待物品列表出现");
                    return;
                }
                autoStarted = true;
                lastItemList = null;
                String locale = (String) access.language.get(access.settings.get(minecraft));
                job = new Job(items, locale, modifiers);
                access.status(player, "开始导出 " + items.size() + " 条 NEI 物品提示");
            }
            if (job == null || modifiers != job.modifiers) return;
            long deadline = System.nanoTime() + 6_000_000;
            do {
                job.write(access, player);
                if (job.index == job.items.size()) {
                    job.finish();
                    access.status(player, "导出完成：" + job.target.getFileName() + "，失败 " + job.errors + " 条");
                    job = null;
                    return;
                }
            } while (System.nanoTime() < deadline);
        } catch (Exception | LinkageError error) {
            FMLLog.severe("FZGTNH item tooltip export failed: %s", error);
            try {
                abort();
            } catch (Exception cleanupError) {
                FMLLog.warning("Could not clean up temporary item tooltip export: %s", cleanupError);
            }
        }
    }

    private void abort() throws Exception {
        Job interrupted = job;
        job = null;
        if (interrupted == null) return;
        try {
            interrupted.writer.close();
        } finally {
            Files.deleteIfExists(interrupted.temp);
        }
    }

    private static final class Job {
        final List<?> items;
        final int modifiers;
        final Path target;
        final Path temp;
        final JsonWriter writer;
        int index;
        int errors;

        Job(List<?> items, String locale, int modifiers) throws Exception {
            this.items = new ArrayList<>(items);
            this.modifiers = modifiers;
            Path dumps = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps");
            Files.createDirectories(dumps);
            String suffix = ((modifiers & 1) != 0 ? "-shift" : "")
                + ((modifiers & 2) != 0 ? "-ctrl" : "") + ((modifiers & 4) != 0 ? "-alt" : "");
            target = dumps.resolve("fzgtnh-item-tooltips-" + locale.replaceAll("[^a-zA-Z0-9_-]", "_") + suffix + ".json");
            temp = Files.createTempFile(dumps, "fzgtnh-item-tooltips-", ".tmp");
            writer = GSON.newJsonWriter(Files.newBufferedWriter(temp, StandardCharsets.UTF_8));
            writer.setIndent("  ");
            writer.beginObject();
            writer.name("schemaVersion").value(1);
            writer.name("locale").value(locale);
            writer.name("modifiers").value(suffix.isEmpty() ? "none" : suffix.substring(1));
            writer.name("neiVersion").value(Loader.instance().getIndexedModList().get("NotEnoughItems").getVersion());
            writer.name("items").beginArray();
        }

        void write(Access access, Object player) throws Exception {
            JsonObject row = new JsonObject();
            try {
                access.read(items.get(index), player, row);
            } catch (Exception | LinkageError error) {
                Throwable cause = error instanceof InvocationTargetException ? error.getCause() : error;
                row.addProperty("exportError", cause.toString());
                errors++;
            }
            if (!row.has("id")) row.addProperty("neiIndex", index);
            GSON.toJson(row, writer);
            index++;
        }

        void finish() throws Exception {
            writer.endArray();
            writer.name("errorCount").value(errors);
            writer.endObject();
            writer.close();
            Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private static final class Access {
        final Class<?> keyboard = Class.forName("org.lwjgl.input.Keyboard");
        final Method keyDown = keyboard.getMethod("isKeyDown", int.class);
        final int f8 = keyCode("F8");
        final int leftShift = keyCode("LSHIFT"), rightShift = keyCode("RSHIFT");
        final int leftCtrl = keyCode("LCONTROL"), rightCtrl = keyCode("RCONTROL");
        final int leftAlt = keyCode("LMENU"), rightAlt = keyCode("RMENU");
        final Class<?> client = Class.forName("net.minecraft.client.Minecraft");
        final Method minecraft = method(client, "func_71410_x", "getMinecraft");
        final Field player = field(client, "field_71439_g", "thePlayer");
        final Field settings = field(client, "field_71474_y", "gameSettings");
        final Field language = field(settings.getType(), "field_74363_ab", "language");
        final Field items = Class.forName("codechicken.nei.ItemList").getField("items");
        final Class<?> stack = Class.forName("net.minecraft.item.ItemStack");
        final Field amount = field(stack, "field_77994_a", "stackSize");
        final Method copy = method(stack, "func_77946_l", "copy");
        final Method item = method(stack, "func_77973_b", "getItem");
        final Method meta = method(stack, "func_77960_j", "getItemDamage");
        final Method tag = method(stack, "func_77978_p", "getTagCompound");
        final Method displayName = method(stack, "func_82833_r", "getDisplayName");
        final Method tooltip = method(stack, "func_82840_a", "getTooltip",
            Class.forName("net.minecraft.entity.player.EntityPlayer"), boolean.class);
        final Method registryId = Class.forName("cpw.mods.fml.common.registry.GameRegistry")
            .getMethod("findUniqueIdentifierFor", Class.forName("net.minecraft.item.Item"));

        Access() throws Exception {}

        void status(Object player, String message) {
            FMLLog.info("FZGTNH item tooltip exporter: %s", message);
            try {
                Object component = Class.forName("net.minecraft.util.ChatComponentText")
                    .getConstructor(String.class).newInstance(message);
                method(player.getClass(), "func_145747_a", "addChatMessage",
                    Class.forName("net.minecraft.util.IChatComponent")).invoke(player, component);
            } catch (ReflectiveOperationException | LinkageError ignored) {
                // The Forge log still carries the status if chat is unavailable.
            }
        }

        void read(Object entry, Object player, JsonObject row) throws Exception {
            Object current = copy.invoke(entry);
            amount.setInt(current, 1);
            Object identifier = registryId.invoke(null, item.invoke(current));
            if (identifier == null) throw new IllegalArgumentException("Unregistered item");
            row.addProperty("id", identifier.toString());
            row.addProperty("meta", (Number) meta.invoke(current));
            Object nbt = tag.invoke(current);
            if (nbt != null) row.addProperty("nbt", nbt.toString());
            row.addProperty("displayName", (String) displayName.invoke(current));
            List<?> normal = new ArrayList<>((List<?>) tooltip.invoke(current, player, false));
            List<?> advanced = (List<?>) tooltip.invoke(current, player, true);
            row.add("tooltip", GSON.toJsonTree(normal));
            if (!normal.equals(advanced)) row.add("advancedTooltip", GSON.toJsonTree(advanced));
        }

        int keyCode(String name) throws Exception {
            return keyboard.getField("KEY_" + name).getInt(null);
        }

        boolean down(int code) throws Exception {
            return (Boolean) keyDown.invoke(null, code);
        }

        int modifiers() throws Exception {
            return ((down(leftShift) || down(rightShift)) ? 1 : 0)
                | ((down(leftCtrl) || down(rightCtrl)) ? 2 : 0)
                | ((down(leftAlt) || down(rightAlt)) ? 4 : 0);
        }

        static Method method(Class<?> type, String runtime, String dev, Class<?>... parameters) throws NoSuchMethodException {
            try { return type.getMethod(runtime, parameters); }
            catch (NoSuchMethodException ignored) { return type.getMethod(dev, parameters); }
        }

        static Field field(Class<?> type, String runtime, String dev) throws Exception {
            try { return type.getField(runtime); }
            catch (NoSuchFieldException ignored) { return type.getField(dev); }
        }
    }
}
