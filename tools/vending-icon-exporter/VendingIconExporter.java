package fzgtnh.vendingicons;

import com.google.gson.GsonBuilder;
import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import cpw.mods.fml.common.FMLCommonHandler;
import cpw.mods.fml.common.Loader;
import cpw.mods.fml.common.Mod;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;
import cpw.mods.fml.relauncher.Side;
import java.awt.image.BufferedImage;
import java.io.InputStreamReader;
import java.io.Writer;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import javax.imageio.ImageIO;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;
import java.util.logging.Level;
import java.util.logging.Logger;

@Mod(modid = "fzgtnhvendingicons", name = "FZGTNH Vending Icon Exporter",
     version = "1.0.0", acceptedMinecraftVersions = "[1.7.10]", acceptableRemoteVersions = "*")
public final class VendingIconExporter {
    private static final Logger LOG = Logger.getLogger("FZGTNH Vending Icons");
    private static final int SIZE = 128;
    private JsonArray requests;
    private final JsonArray results = new JsonArray();
    private Path output;
    private int index;
    private boolean finished;

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        if (FMLCommonHandler.instance().getSide() == Side.CLIENT) {
            FMLCommonHandler.instance().bus().register(this);
        }
    }

    @SubscribeEvent
    public void onRenderTick(TickEvent.RenderTickEvent event) {
        if (finished || event.phase != TickEvent.Phase.END) return;
        try {
            Class<?> minecraftType = Class.forName("net.minecraft.client.Minecraft");
            Object minecraft = method(minecraftType, "func_71410_x", "getMinecraft").invoke(null);
            if (field(minecraftType, "field_71439_g", "thePlayer").get(minecraft) == null) return;
            if (requests == null) {
                try (InputStreamReader in = new InputStreamReader(getClass().getResourceAsStream("/requests.json"), StandardCharsets.UTF_8)) {
                    requests = new JsonParser().parse(in).getAsJsonArray();
                }
                output = Loader.instance().getConfigDir().toPath().getParent()
                    .resolve("dumps").resolve("fzgtnh-vending-icons");
                Files.createDirectories(output);
            }
            capture(minecraft, requests.get(index).getAsJsonObject());
            if (++index == requests.size()) finish();
        } catch (Exception | LinkageError error) {
            finished = true;
            LOG.log(Level.SEVERE, "Could not export vending icons", error);
        }
    }

    private void capture(Object minecraft, JsonObject request) {
        String id = request.get("id").getAsString();
        int meta = request.get("meta").getAsInt();
        JsonObject result = new JsonObject();
        result.addProperty("key", request.get("key").getAsString());
        result.addProperty("id", id);
        result.addProperty("meta", meta);
        results.add(result);
        try {
            String[] parts = id.split(":", 2);
            Object item = Class.forName("cpw.mods.fml.common.registry.GameRegistry")
                .getMethod("findItem", String.class, String.class).invoke(null, parts[0], parts[1]);
            if (item == null) {
                result.addProperty("status", "unknown-item");
                return;
            }
            Class<?> stackType = Class.forName("net.minecraft.item.ItemStack");
            Object stack = stackType.getConstructor(Class.forName("net.minecraft.item.Item"), int.class, int.class)
                .newInstance(item, 1, meta);
            try {
                Object name = method(stackType, "func_82833_r", "getDisplayName").invoke(stack);
                if (name != null) result.addProperty("name", name.toString());
            } catch (ReflectiveOperationException ignored) {
                // A localized name is optional, even when the item's renderer works.
            }
            BufferedImage image = render(minecraft, stack);
            if (image == null) {
                result.addProperty("status", "blank");
                return;
            }
            String file = String.format(java.util.Locale.ROOT, "%02d-%s.png", index + 1,
                request.get("key").getAsString().replaceAll("[^a-zA-Z0-9_.-]", "_"));
            if (!ImageIO.write(image, "PNG", output.resolve(file).toFile()))
                throw new IllegalStateException("PNG writer unavailable");
            result.addProperty("file", file);
            result.addProperty("status", "rendered");
        } catch (Exception | LinkageError error) {
            Throwable cause = error.getCause() == null ? error : error.getCause();
            result.addProperty("status", "error");
            result.addProperty("error", cause.toString());
            LOG.log(Level.WARNING, "Icon capture failed for " + id + "@" + meta, cause);
        }
    }

    private void finish() throws Exception {
        JsonObject manifest = new JsonObject();
        manifest.addProperty("schemaVersion", 1);
        manifest.add("items", results);
        Path temporary = output.resolve("manifest.json.tmp");
        try (Writer writer = Files.newBufferedWriter(temporary, StandardCharsets.UTF_8)) {
            new GsonBuilder().setPrettyPrinting().disableHtmlEscaping().create().toJson(manifest, writer);
        }
        Files.move(temporary, output.resolve("manifest.json"), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        finished = true;
        LOG.info("Finished exporting " + results.size() + " vending icons to " + output);
    }

    private static BufferedImage render(Object minecraft, Object stack) throws Exception {
        Class<?> framebufferType = Class.forName("net.minecraft.client.shader.Framebuffer");
        Class<?> lighting = Class.forName("net.minecraft.client.renderer.RenderHelper");
        Class<?> fontType = Class.forName("net.minecraft.client.gui.FontRenderer");
        Class<?> textureType = Class.forName("net.minecraft.client.renderer.texture.TextureManager");
        Class<?> stackType = Class.forName("net.minecraft.item.ItemStack");
        Class<?> renderType = Class.forName("net.minecraft.client.renderer.entity.RenderItem");
        Object texture = method(minecraft.getClass(), "func_110434_K", "getTextureManager").invoke(minecraft);
        Object font = field(minecraft.getClass(), "field_71466_p", "fontRenderer").get(minecraft);
        Object item = method(stackType, "func_77973_b", "getItem").invoke(stack);
        Object customFont = item.getClass().getMethod("getFontRenderer", stackType).invoke(item, stack);
        if (customFont != null) font = customFont;

        Object previous = method(minecraft.getClass(), "func_147110_a", "getFramebuffer").invoke(minecraft);
        Method bind = method(framebufferType, "func_147610_a", "bindFramebuffer", boolean.class);
        Method delete = method(framebufferType, "func_147608_a", "deleteFramebuffer");
        Method draw = method(renderType, "func_82406_b", "renderItemIntoGUI",
            fontType, textureType, stackType, int.class, int.class);
        Object renderer = renderType.getConstructor().newInstance();
        Class<?> blocksType = Class.forName("net.minecraft.client.renderer.RenderBlocks");
        Object blocks = blocksType.getConstructor().newInstance();
        Method forgeRender = Class.forName("net.minecraftforge.client.ForgeHooksClient").getMethod(
            "renderInventoryItem", blocksType, textureType, stackType, boolean.class, float.class, float.class, float.class);
        ByteBuffer pixels = BufferUtils.createByteBuffer(SIZE * SIZE * 4);
        int matrixMode = GL11.glGetInteger(GL11.GL_MATRIX_MODE);
        int projectionDepth = GL11.glGetInteger(GL11.GL_PROJECTION_STACK_DEPTH);
        int modelDepth = GL11.glGetInteger(GL11.GL_MODELVIEW_STACK_DEPTH);
        GL11.glPushAttrib(GL11.GL_ALL_ATTRIB_BITS);
        Object framebuffer = null;
        try {
            framebuffer = framebufferType.getConstructor(int.class, int.class, boolean.class)
                .newInstance(SIZE, SIZE, true);
            bind.invoke(framebuffer, true);
            GL11.glDisable(GL11.GL_SCISSOR_TEST);
            GL11.glColorMask(true, true, true, true);
            GL11.glDepthMask(true);
            GL11.glClearColor(0f, 0f, 0f, 0f);
            GL11.glClear(GL11.GL_COLOR_BUFFER_BIT | GL11.GL_DEPTH_BUFFER_BIT);
            GL11.glMatrixMode(GL11.GL_PROJECTION);
            GL11.glPushMatrix();
            GL11.glLoadIdentity();
            GL11.glOrtho(0, 32, 32, 0, 1000, 3000);
            GL11.glMatrixMode(GL11.GL_MODELVIEW);
            GL11.glPushMatrix();
            GL11.glLoadIdentity();
            GL11.glTranslatef(0, 0, -2000);
            GL11.glColor4f(1, 1, 1, 1);
            method(lighting, "func_74520_c", "enableGUIStandardItemLighting").invoke(null);
            boolean custom = (Boolean) forgeRender.invoke(null, blocks, texture, stack, true, 0f, 8f, 8f);
            if (!custom) draw.invoke(renderer, font, texture, stack, 8, 8);
            GL11.glReadPixels(0, 0, SIZE, SIZE, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, pixels);
        } finally {
            try {
                restoreMatrix(GL11.GL_MODELVIEW, GL11.GL_MODELVIEW_STACK_DEPTH, modelDepth);
                restoreMatrix(GL11.GL_PROJECTION, GL11.GL_PROJECTION_STACK_DEPTH, projectionDepth);
                if (framebuffer != null) delete.invoke(framebuffer);
                bind.invoke(previous, false);
            } finally {
                GL11.glMatrixMode(matrixMode);
                GL11.glPopAttrib();
            }
        }

        BufferedImage image = new BufferedImage(SIZE, SIZE, BufferedImage.TYPE_INT_ARGB);
        boolean visible = false;
        for (int y = 0; y < SIZE; y++) for (int x = 0; x < SIZE; x++) {
            int i = (y * SIZE + x) * 4;
            int alpha = pixels.get(i + 3) & 255;
            visible |= alpha != 0;
            image.setRGB(x, SIZE - 1 - y, (alpha << 24) | ((pixels.get(i) & 255) << 16) |
                ((pixels.get(i + 1) & 255) << 8) | (pixels.get(i + 2) & 255));
        }
        return visible ? image : null;
    }

    private static void restoreMatrix(int mode, int depthKey, int depth) {
        GL11.glMatrixMode(mode);
        for (int current = GL11.glGetInteger(depthKey); current > depth; current--) GL11.glPopMatrix();
    }

    private static Field field(Class<?> type, String srg, String name) throws NoSuchFieldException {
        try { return type.getField(srg); }
        catch (NoSuchFieldException ignored) { return type.getField(name); }
    }

    private static Method method(Class<?> type, String srg, String name, Class<?>... params) throws NoSuchMethodException {
        try { return type.getMethod(srg, params); }
        catch (NoSuchMethodException ignored) { return type.getMethod(name, params); }
    }
}
