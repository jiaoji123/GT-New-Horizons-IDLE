package fzgtnh.structurefaces;

import com.google.gson.*;
import cpw.mods.fml.common.*;
import cpw.mods.fml.common.event.FMLInitializationEvent;
import cpw.mods.fml.common.eventhandler.SubscribeEvent;
import cpw.mods.fml.common.gameevent.TickEvent;
import cpw.mods.fml.relauncher.Side;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.*;
import java.lang.reflect.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.IdentityHashMap;
import java.util.Locale;
import java.util.Map;
import javax.imageio.ImageIO;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;

@Mod(modid="fzgtnhstructurefaces", name="FZGTNH Structure Face Exporter", version="1.0.5",
    acceptedMinecraftVersions="[1.7.10]", acceptableRemoteVersions="*")
public final class StructureFaceExporter {
    private static final int[] FACE_ORDER = {5, 4, 1, 0, 3, 2};
    private final Gson gson = new GsonBuilder().setPrettyPrinting().create();
    private final JsonArray results = new JsonArray();
    private Path output;
    private JsonArray requests;
    private int cursor;
    private boolean finished;
    private BufferedImage atlas;
    private Class<?> renderContext;
    private Class<?> direction;
    private Class<?> block;
    private Class<?> icon;
    private Object[] directions;
    private Object[] machines;

    @Mod.EventHandler
    public void init(FMLInitializationEvent event) {
        if (FMLCommonHandler.instance().getSide() == Side.CLIENT) FMLCommonHandler.instance().bus().register(this);
    }

    @SubscribeEvent
    public void tick(TickEvent.RenderTickEvent event) {
        if (finished || event.phase != TickEvent.Phase.END) return;
        try {
            Class<?> mc = Class.forName("net.minecraft.client.Minecraft");
            Object game = method(mc, "func_71410_x", "getMinecraft").invoke(null);
            if (field(mc, "field_71439_g", "thePlayer").get(game) == null) return;
            if (requests == null) prepare(mc, game);
            if (requests.size() == 0) {
                finished = true;
                return;
            }
            for (int budget = 0; cursor < requests.size() && budget < 12; budget++) {
                capture(requests.get(cursor).getAsString(), cursor);
                cursor++;
            }
            if (cursor == requests.size()) {
                JsonObject manifest = new JsonObject();
                manifest.addProperty("schemaVersion", 1);
                manifest.add("items", results);
                try (Writer writer = Files.newBufferedWriter(output.resolve("manifest.json"), StandardCharsets.UTF_8)) {
                    gson.toJson(manifest, writer);
                }
                finished = true;
                atlas = null;
            }
        } catch (Exception | LinkageError failure) {
            finished = true;
            FMLLog.severe("Structure face export failed: %s", failure);
        }
    }

    private void exportNeiMultiblocks() throws Exception {
        String handler = "blockrenderer6343.integration.gregtech.GTNEIMultiblockHandler";
        Object entries = Class.forName(handler).getField("multiblocksList").get(null);
        Map<Object, Integer> registeredIds = new IdentityHashMap<>();
        for (int id = 0; id < machines.length; id++) {
            if (machines[id] != null) registeredIds.put(machines[id], id);
        }
        Class<?> mte = Class.forName("gregtech.api.interfaces.metatileentity.IMetaTileEntity");
        Method localName = mte.getMethod("getLocalName");
        Method metaName = mte.getMethod("getMetaName");
        JsonArray items = new JsonArray();
        for (Object entry : (Iterable<?>) entries) {
            JsonObject item = new JsonObject();
            item.addProperty("page", items.size() + 1);
            Integer id = registeredIds.get(entry);
            if (id != null) item.addProperty("id", "gregtech:gt.blockmachines@" + id);
            item.addProperty("className", entry.getClass().getName());
            item.addProperty("metaName", (String) metaName.invoke(entry));
            item.addProperty("displayName", (String) localName.invoke(entry));
            items.add(item);
        }
        if (items.size() == 0) throw new IOException("NEI has no registered GT multiblocks");
        JsonObject result = new JsonObject();
        result.addProperty("schemaVersion", 1);
        result.addProperty("handler", handler);
        result.addProperty("count", items.size());
        result.add("items", items);
        try (Writer writer = Files.newBufferedWriter(output.resolve("nei-gt-multiblocks.json"), StandardCharsets.UTF_8)) {
            gson.toJson(result, writer);
        }
    }

    private void prepare(Class<?> mc, Object game) throws Exception {
        output = Loader.instance().getConfigDir().toPath().getParent().resolve("dumps/fzgtnh-structure-faces");
        Files.createDirectories(output);
        machines = (Object[]) Class.forName("gregtech.api.GregTechAPI").getField("METATILEENTITIES").get(null);
        try {
            exportNeiMultiblocks();
        } catch (Exception | LinkageError failure) {
            FMLLog.severe("NEI GT multiblock list export failed: %s", failure);
        }
        try (Reader reader = new InputStreamReader(getClass().getResourceAsStream("/requests.json"), StandardCharsets.UTF_8)) {
            requests = new JsonParser().parse(reader).getAsJsonArray();
        }
        if (requests.size() == 0) return;
        Files.deleteIfExists(output.resolve("manifest.json"));
        block = Class.forName("net.minecraft.block.Block");
        icon = Class.forName("net.minecraft.util.IIcon");
        direction = Class.forName("net.minecraftforge.common.util.ForgeDirection");
        directions = direction.getEnumConstants();
        renderContext = Class.forName("gregtech.api.render.ISBRContext");
        Class<?> textureMap = Class.forName("net.minecraft.client.renderer.texture.TextureMap");
        Class<?> location = Class.forName("net.minecraft.util.ResourceLocation");
        Object manager = method(mc, "func_110434_K", "getTextureManager").invoke(game);
        Object blocks = field(textureMap, "field_110575_b", "locationBlocksTexture").get(null);
        int previous = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
        try {
            method(manager.getClass(), "func_110577_a", "bindTexture", location).invoke(manager, blocks);
            int width = GL11.glGetTexLevelParameteri(GL11.GL_TEXTURE_2D, 0, GL11.GL_TEXTURE_WIDTH);
            int height = GL11.glGetTexLevelParameteri(GL11.GL_TEXTURE_2D, 0, GL11.GL_TEXTURE_HEIGHT);
            if (width <= 0 || height <= 0 || (long) width * height > 67108864L) throw new IOException("Invalid block atlas dimensions");
            ByteBuffer pixels = BufferUtils.createByteBuffer(width * height * 4);
            GL11.glGetTexImage(GL11.GL_TEXTURE_2D, 0, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, pixels);
            atlas = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
            int[] scan = new int[width];
            for (int y = 0; y < height; y++) {
                for (int x = 0; x < width; x++) {
                    int r = pixels.get() & 255, g = pixels.get() & 255, b = pixels.get() & 255, a = pixels.get() & 255;
                    scan[x] = a << 24 | r << 16 | g << 8 | b;
                }
                atlas.setRGB(0, y, width, 1, scan, 0, width);
            }
        } finally {
            GL11.glBindTexture(GL11.GL_TEXTURE_2D, previous);
        }
    }

    private void capture(String key, int index) {
        JsonObject result = new JsonObject();
        result.addProperty("id", key);
        results.add(result);
        try {
            String[] variant = key.split("@", 2);
            int meta = variant.length == 2 ? Integer.parseInt(variant[1]) : 0;
            String[] name = variant[0].split(":", 2);
            boolean machine = variant[0].equals("gregtech:gt.blockmachines");
            Object source = machine && meta >= 0 && meta < machines.length ? machines[meta] : null;
            if (machine && source == null) throw new IOException("Machine metadata not registered");
            // The decay warehouse uses water buckets to place water source blocks.
            String blockName = variant[0].equals("minecraft:water_bucket") ? "water" : name[1];
            Object actualBlock = source == null ? findBlock(name[0], blockName) : null;
            if (source == null && actualBlock == null) throw new IOException("Block ID not registered");
            int color = source == null ? (Integer) method(block, "func_149741_i", "getRenderColor", int.class).invoke(actualBlock, meta) : 0xffffff;
            BufferedImage[] faces = new BufferedImage[6];
            for (int i = 0; i < FACE_ORDER.length; i++) {
                int side = FACE_ORDER[i];
                faces[i] = source != null ? machineFace(source, side) :
                    sprite(method(block, "func_149691_a", "getIcon", int.class, int.class).invoke(actualBlock, side, meta), color, false);
                if (faces[i] == null) throw new IOException("Invalid face " + side);
            }
            JsonArray files = new JsonArray();
            for (int i = 0; i < faces.length; i++) {
                String file = String.format(Locale.ROOT, "%04d-%d.png", index, i);
                if (!ImageIO.write(faces[i], "PNG", output.resolve(file).toFile())) throw new IOException("PNG writer unavailable");
                files.add(new JsonPrimitive(file));
            }
            result.add("faces", files);
            result.addProperty("status", source != null ? "runtime-machine-faces" : "runtime-block-faces");
        } catch (Exception | LinkageError failure) {
            Throwable cause = failure.getCause() == null ? failure : failure.getCause();
            result.addProperty("status", "unresolved");
            result.addProperty("reason", cause.toString());
        }
    }

    private Object findBlock(String mod, String name) throws Exception {
        if (mod.equals("minecraft")) {
            Object registry = field(block, "field_149771_c", "blockRegistry").get(null);
            Object found = method(registry.getClass(), "func_82594_a", "getObject", String.class)
                .invoke(registry, mod + ":" + name);
            if (found != null) return found;
        }
        Method find = Class.forName("cpw.mods.fml.common.registry.GameRegistry").getMethod("findBlock", String.class, String.class);
        Object found = find.invoke(null, mod, name);
        if (found != null) return found;
        Class<?> registryType = Class.forName("cpw.mods.fml.common.registry.GameData");
        Object registry = registryType.getMethod("getBlockRegistry").invoke(null);
        Object all = method(registry.getClass(), "func_148742_b", "getKeys").invoke(registry);
        for (Object candidate : (Iterable<?>) all) {
            String id = candidate.toString();
            if (!id.equalsIgnoreCase(mod + ":" + name)) continue;
            String[] actual = id.split(":", 2);
            return find.invoke(null, actual[0], actual[1]);
        }
        return null;
    }

    private BufferedImage machineFace(Object machine, int side) throws Exception {
        Class<?> mte = Class.forName("gregtech.api.interfaces.metatileentity.IMetaTileEntity");
        Object tile = mte.getMethod("getBaseMetaTileEntity").invoke(machine);
        Class<?> base = Class.forName("gregtech.api.interfaces.tileentity.IGregTechTileEntity");
        Object[] layers = (Object[]) mte.getMethod("getTexture", base, direction, direction, int.class, boolean.class, boolean.class)
            .invoke(machine, tile, directions[side], directions[2], -1, false, false);
        java.util.List<BufferedImage> images = new java.util.ArrayList<>();
        for (Object layer : layers) append(images, layer, side);
        if (images.isEmpty()) return null;
        int size = 0;
        for (BufferedImage image : images) size = Math.max(size, Math.max(image.getWidth(), image.getHeight()));
        BufferedImage canvas = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
        Graphics2D graphics = canvas.createGraphics();
        try {
            graphics.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
            for (BufferedImage image : images) graphics.drawImage(image, 0, 0, size, size, null);
        } finally {
            graphics.dispose();
        }
        return canvas;
    }

    private void append(java.util.List<BufferedImage> images, Object layer, int side) throws Exception {
        if (layer == null) return;
        String type = layer.getClass().getSimpleName();
        if (type.equals("GTMultiTextureRender") || type.equals("GTSidedTextureRender")) {
            Field textures = layer.getClass().getDeclaredField("mTextures");
            textures.setAccessible(true);
            Object[] children = (Object[]) textures.get(layer);
            if (type.equals("GTSidedTextureRender")) append(images, children[side], side);
            else for (Object child : children) append(images, child, side);
            return;
        }
        Object face = layer.getClass().getMethod("getIcon", int.class, renderContext).invoke(layer, side, null);
        if (face == null) throw new IOException("Texture layer has no atlas sprite");
        int color = 0xffffff;
        try {
            short[] rgb = (short[]) layer.getClass().getMethod("getRGBA").invoke(layer);
            color = (rgb[0] & 255) << 16 | (rgb[1] & 255) << 8 | rgb[2] & 255;
        } catch (NoSuchMethodException ignored) {
            // Copied blocks do not have a separate tint.
        }
        images.add(sprite(face, color, true));
        try {
            Object overlay = layer.getClass().getMethod("getIcon", direction, boolean.class, renderContext)
                .invoke(layer, directions[side], true, null);
            if (overlay != null) images.add(sprite(overlay, 0xffffff, true));
        } catch (NoSuchMethodException ignored) {
            // A plain texture layer has no second overlay.
        }
    }

    private BufferedImage sprite(Object face, int color, boolean machineLayer) throws Exception {
        if (face == null) throw new IOException("Missing atlas sprite");
        String name = (String) method(icon, "func_94215_i", "getIconName").invoke(face);
        if ("missingno".equals(name)) throw new IOException("Missing atlas sprite");
        int x = Math.round(((Float) method(icon, "func_94209_e", "getMinU").invoke(face)) * atlas.getWidth());
        int y = Math.round(((Float) method(icon, "func_94206_g", "getMinV").invoke(face)) * atlas.getHeight());
        int w = (Integer) method(icon, "func_94211_a", "getIconWidth").invoke(face);
        int h = (Integer) method(icon, "func_94216_b", "getIconHeight").invoke(face);
        if (w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > atlas.getWidth() || y + h > atlas.getHeight())
            throw new IOException("Sprite outside atlas: " + name);
        BufferedImage image = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        boolean visible = false;
        for (int row = 0; row < h; row++) {
            for (int column = 0; column < w; column++) {
                int pixel = atlas.getRGB(x + column, y + row);
                int r = (pixel >> 16 & 255) * (color >> 16 & 255) / 255;
                int g = (pixel >> 8 & 255) * (color >> 8 & 255) / 255;
                int b = (pixel & 255) * (color & 255) / 255;
                visible |= (pixel >>> 24) != 0;
                image.setRGB(column, row, pixel & 0xff000000 | r << 16 | g << 8 | b);
            }
        }
        if (!visible && !(machineLayer && "invisible".equals(name))) throw new IOException("Transparent sprite: " + name);
        return image;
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
