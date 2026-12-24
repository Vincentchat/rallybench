# The outlines of all plants from their pictures: alpha at half size, raw bytes.   py silhouettes.py imp_base.avif out.raw
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGBA').getchannel('A')
open(sys.argv[2], 'wb').write(im.resize((im.width // 2, im.height // 2), Image.BOX).tobytes())
