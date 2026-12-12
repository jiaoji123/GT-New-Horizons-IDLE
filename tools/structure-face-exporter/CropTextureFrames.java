import java.awt.image.BufferedImage;
import java.nio.file.Path;
import javax.imageio.ImageIO;

final class CropTextureFrames {
    public static void main(String[] args) throws Exception {
        Path directory = Path.of(args[0]);
        for (int i = 1; i < args.length; i += 2) {
            Path file = directory.resolve(args[i]);
            int index = Integer.parseInt(args[i + 1]);
            BufferedImage strip = ImageIO.read(file.toFile());
            int size = strip.getWidth();
            if (index < 0 || index >= strip.getHeight() / size || strip.getHeight() % size != 0)
                throw new IllegalArgumentException("Invalid animation frame in " + file);
            BufferedImage frame = strip.getSubimage(0, index * size, size, size);
            if (!ImageIO.write(frame, "PNG", file.toFile()))
                throw new IllegalStateException("PNG writer unavailable");
        }
    }
}
