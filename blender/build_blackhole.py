"""Black hole assets, built procedurally in Blender (Cycles) for the portfolio.

Run:   blender -b --python blender/build_blackhole.py [-- --size 4096]

Outputs
  public/textures/disk.png     RGBA accretion-disk gas map  (u = angle, v = log radius, top = outer edge)
  public/textures/nebula.jpg   equirectangular deep-space backdrop (blue/violet nebula, dust lanes, Milky Way)
  blender/black_hole.blend     the BLACK_HOLE scene (EventHorizon, AccretionDisk, glow, dust, lensing arcs, lighting)
  blender/preview.png          a Cycles beauty render of that scene

The website keeps ONE black hole: a real-time ray tracer bends light around the horizon (true gravitational
lensing) and samples the two baked textures above for the gas and the sky.
"""
import bpy, bmesh, math, os, sys, random
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TEX = os.path.join(ROOT, "public", "textures")
os.makedirs(TEX, exist_ok=True)
SIZE = 4096
if "--size" in sys.argv:
    SIZE = int(sys.argv[sys.argv.index("--size") + 1])
TAU = 2 * math.pi


# ------------------------------------------------------------------ node helpers
class G:
    """Tiny node-graph DSL so the shader trees below read like formulas."""

    def __init__(self, nt):
        self.nt = nt
        self.y = 0

    def n(self, kind, **props):
        node = self.nt.nodes.new(kind)
        node.location = (len(self.nt.nodes) * 40 % 1600, -(len(self.nt.nodes) * 55 % 1200))
        for k, v in props.items():
            setattr(node, k, v)
        return node

    def put(self, sock, val):
        if val is None:
            return
        if isinstance(val, bpy.types.NodeSocket):
            self.nt.links.new(val, sock)
        elif isinstance(val, (tuple, list)):
            sock.default_value = val
        else:
            sock.default_value = val

    def math(self, op, a=None, b=None, c=None, clamp=False):
        m = self.n("ShaderNodeMath", operation=op)
        m.use_clamp = clamp
        for i, v in enumerate((a, b, c)):
            self.put(m.inputs[i], v)
        return m.outputs[0]

    def vmath(self, op, a=None, b=None, scale=None):
        m = self.n("ShaderNodeVectorMath", operation=op)
        self.put(m.inputs[0], a)
        if b is not None:
            self.put(m.inputs[1], b)
        if scale is not None:
            self.put(m.inputs["Scale"], scale)
        return m.outputs[0] if op not in ("DOT_PRODUCT", "LENGTH", "DISTANCE") else m.outputs["Value"]

    def combine(self, x, y, z):
        c = self.n("ShaderNodeCombineXYZ")
        self.put(c.inputs[0], x)
        self.put(c.inputs[1], y)
        self.put(c.inputs[2], z)
        return c.outputs[0]

    def noise(self, vec, scale=1.0, detail=4.0, rough=0.5, distortion=0.0, w=None):
        t = self.n("ShaderNodeTexNoise", noise_dimensions="3D", normalize=True)
        self.put(t.inputs["Vector"], vec)
        t.inputs["Scale"].default_value = scale
        t.inputs["Detail"].default_value = detail
        t.inputs["Roughness"].default_value = rough
        t.inputs["Distortion"].default_value = distortion
        return t.outputs["Fac"], t.outputs["Color"]

    def maprange(self, v, a, b, clamp=True, smooth=False):
        m = self.n("ShaderNodeMapRange", interpolation_type="SMOOTHSTEP" if smooth else "LINEAR", clamp=clamp)
        self.put(m.inputs["Value"], v)
        m.inputs["From Min"].default_value = a
        m.inputs["From Max"].default_value = b
        return m.outputs["Result"]

    def ramp(self, fac, stops):
        r = self.n("ShaderNodeValToRGB")
        els = r.color_ramp.elements
        while len(els) < len(stops):
            els.new(0.5)
        for el, (pos, col) in zip(els, stops):
            el.position = pos
            el.color = (*col, 1.0)
        self.put(r.inputs["Fac"], fac)
        return r.outputs["Color"]

    def mix(self, fac, a, b):
        m = self.n("ShaderNodeMix", data_type="RGBA")
        self.put(m.inputs[0], fac)
        self.put(m.inputs[6], a)
        self.put(m.inputs[7], b)
        return m.outputs[2]


# ------------------------------------------------------------------ accretion-disk material
def disk_material(mode_value=None, name="AccretionDiskGas"):
    """UV space: u = angle (0..1), v = log-radius (0 inner edge .. 1 outer edge).
    `mode_value` (Value node output) selects RGB (0) or alpha-as-grey (1) for baking."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    g = G(nt)
    uv = g.n("ShaderNodeTexCoord").outputs["UV"]
    sep = g.n("ShaderNodeSeparateXYZ")
    nt.links.new(uv, sep.inputs[0])
    u, v = sep.outputs[0], sep.outputs[1]

    th = g.math("MULTIPLY", u, TAU)
    ths = g.math("ADD", th, g.math("MULTIPLY", v, 2.2))      # gentle spiral so ribbons sweep, not ring
    cx, sy = g.math("COSINE", ths), g.math("SINE", ths)

    def cyl(a, b, off=0.0):
        return g.combine(g.math("MULTIPLY", cx, a), g.math("MULTIPLY", sy, a), g.math("ADD", g.math("MULTIPLY", v, b), off))

    # domain warp: makes every structure weave and flow like silk
    _, wcol = g.noise(cyl(1.1, 3.0), scale=1.0, detail=3.0, rough=0.5)
    w = g.vmath("SCALE", g.vmath("SUBTRACT", wcol, (0.5, 0.5, 0.5)), scale=3.6)

    # long luminous ribbons
    big, _ = g.noise(g.vmath("ADD", cyl(2.4, 1.8), w), scale=1.0, detail=5.0, rough=0.5, distortion=0.6)
    big = g.maprange(big, 0.3, 0.7, smooth=True)
    # fine filaments / wisps
    fil, _ = g.noise(g.vmath("ADD", cyl(2.0, 5.0, 4.0), g.vmath("SCALE", w, scale=0.6)), scale=1.0, detail=4.0, rough=0.5)
    fil = g.maprange(fil, 0.3, 0.75, smooth=True)
    streak = g.math("ADD", g.math("MULTIPLY", big, 0.8), g.math("MULTIPLY", g.math("MULTIPLY", big, g.math("ADD", fil, 0.4)), 0.2))
    # secondary wide haze
    haze, _ = g.noise(g.vmath("ADD", cyl(1.6, 1.4, 9.0), g.vmath("SCALE", w, scale=0.8)), scale=1.0, detail=5.0, rough=0.5)

    # dark dust lanes (ridged noise) + fine dust filaments in front of the disk
    n1, _ = g.noise(g.vmath("ADD", cyl(0.8, 2.4, 5.0), g.vmath("SCALE", w, scale=2.0)), scale=1.0, detail=4.0, rough=0.5)
    ridge = g.math("SUBTRACT", 1.0, g.math("ABSOLUTE", g.math("SUBTRACT", g.math("MULTIPLY", n1, 2.0), 1.0)))
    mask_n, _ = g.noise(cyl(0.8, 1.6, 21.0), scale=1.0, detail=3.0)
    lane = g.math("MULTIPLY", g.maprange(ridge, 0.8, 0.975, smooth=True), g.maprange(mask_n, 0.42, 0.62, smooth=True))
    n2, _ = g.noise(g.vmath("ADD", cyl(2.4, 18.0, 2.0), g.vmath("SCALE", w, scale=1.4)), scale=1.0, detail=8.0, rough=0.6)
    ridge2 = g.math("SUBTRACT", 1.0, g.math("ABSOLUTE", g.math("SUBTRACT", g.math("MULTIPLY", n2, 2.0), 1.0)))
    fine_lane = g.math("MULTIPLY", g.maprange(ridge2, 0.94, 0.995, smooth=True), g.maprange(mask_n, 0.38, 0.6, smooth=True))

    clump, _ = g.noise(cyl(3.0, 1.2, 12.0), scale=1.0, detail=4.0)

    # hot spots near the inner edge (warm, they orbit once the website rotates the texture)
    def spot(u0, v0, wu, wv):
        du = g.math("ABSOLUTE", g.math("SUBTRACT", u, u0))
        du = g.math("MINIMUM", du, g.math("SUBTRACT", 1.0, du))
        a = g.math("POWER", g.math("DIVIDE", du, wu), 2.0)
        b = g.math("POWER", g.math("DIVIDE", g.math("SUBTRACT", v, v0), wv), 2.0)
        return g.math("EXPONENT", g.math("MULTIPLY", g.math("ADD", a, b), -1.0))

    hs = g.math("ADD", spot(0.14, 0.07, 0.035, 0.05), g.math("MULTIPLY", spot(0.45, 0.12, 0.05, 0.06), 0.7))
    hs = g.math("ADD", hs, g.math("MULTIPLY", spot(0.75, 0.05, 0.045, 0.05), 0.8))
    hs = g.math("ADD", hs, g.math("MULTIPLY", spot(0.92, 0.2, 0.04, 0.07), 0.5))

    # radial profile: bright at the inner edge, fading outward
    prof = g.math("MULTIPLY", g.math("EXPONENT", g.math("MULTIPLY", v, -1.0)), g.maprange(v, 0.0, 0.01, smooth=True))
    prof = g.math("MULTIPLY", prof, g.math("SUBTRACT", 1.0, g.maprange(v, 0.78, 1.0, smooth=True)))

    col = g.ramp(v, [(0.0, (1.0, 0.97, 1.0)), (0.07, (0.92, 0.86, 1.0)), (0.22, (0.74, 0.64, 1.0)), (0.5, (0.5, 0.4, 0.98)), (0.92, (0.3, 0.38, 0.92))])

    bright = g.math("MULTIPLY", g.math("ADD", g.math("MULTIPLY", streak, 2.0), 0.25), g.math("ADD", g.math("MULTIPLY", clump, 1.2), 0.5))
    # slow brightness variation from the wide haze keeps the disk from looking uniform
    bright = g.math("MULTIPLY", bright, g.math("ADD", g.math("MULTIPLY", haze, 0.8), 0.6))
    dark = g.math("MULTIPLY", g.math("SUBTRACT", 1.0, g.math("MULTIPLY", lane, 0.95)),
                  g.math("SUBTRACT", 1.0, g.math("MULTIPLY", g.math("MULTIPLY", fine_lane, 0.0), g.math("ADD", streak, 0.4))))
    base = g.vmath("SCALE", col, scale=g.math("MULTIPLY", g.math("MULTIPLY", bright, prof), dark))
    warm = g.vmath("SCALE", g.combine(1.0, 0.62, 0.3), scale=g.math("MULTIPLY", g.math("MULTIPLY", hs, g.math("ADD", streak, 0.5)), g.math("MULTIPLY", prof, 1.3)))
    rgb = g.vmath("ADD", base, warm)

    # fine glittering particles in the gas
    vor = g.n("ShaderNodeTexVoronoi", voronoi_dimensions="3D", feature="F1")
    nt.links.new(g.combine(g.math("MULTIPLY", cx, 90.0), g.math("MULTIPLY", sy, 90.0), g.math("MULTIPLY", v, 140.0)), vor.inputs["Vector"])
    vor.inputs["Scale"].default_value = 1.0
    sparks = g.math("MULTIPLY", g.maprange(vor.outputs["Distance"], 0.16, 0.0, smooth=True), g.math("MULTIPLY", g.maprange(haze, 0.45, 0.8), 1.0))
    # (the glittering-particle layer was removed: it read as static once lensed and compressed)

    alpha = g.math("ADD", g.math("MULTIPLY", g.math("MULTIPLY", prof, g.math("ADD", g.math("MULTIPLY", streak, 0.9), 0.55)), g.math("SUBTRACT", 1.0, g.math("MULTIPLY", lane, 0.3))),
                   g.math("MULTIPLY", g.math("MULTIPLY", hs, 0.4), prof))
    alpha = g.math("MINIMUM", alpha, 0.97)

    rgb_half = g.vmath("SCALE", rgb, scale=0.5)                 # headroom: the website doubles it back
    grey = g.combine(alpha, alpha, alpha)
    out_col = g.mix(mode_value if mode_value is not None else 0.0, rgb_half, grey)
    em = g.n("ShaderNodeEmission")
    nt.links.new(out_col, em.inputs["Color"])
    em.inputs["Strength"].default_value = 1.0
    o = g.n("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs[0], o.inputs["Surface"])
    return m, alpha, rgb


# ------------------------------------------------------------------ nebula world
def nebula_world():
    w = bpy.data.worlds.new("SpaceBackground")
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    g = G(nt)
    d = g.n("ShaderNodeTexCoord").outputs["Generated"]          # direction on the sphere
    dn = g.vmath("NORMALIZE", g.vmath("SUBTRACT", d, (0.5, 0.5, 0.5)))
    # Milky-Way band: a tilted great circle
    band_n = (-0.35, 0.8, 0.5)
    bz = g.vmath("DOT_PRODUCT", dn, band_n)
    band = g.math("EXPONENT", g.math("MULTIPLY", g.math("MULTIPLY", bz, bz), -16.0))

    _, wc = g.noise(dn, scale=2.2, detail=3.0)
    warp = g.vmath("SCALE", g.vmath("SUBTRACT", wc, (0.5, 0.5, 0.5)), scale=1.8)
    p = g.vmath("ADD", g.vmath("SCALE", dn, scale=3.0), warp)
    cl, _ = g.noise(p, scale=1.0, detail=9.0, rough=0.58, distortion=0.4)
    cl2, _ = g.noise(g.vmath("ADD", g.vmath("SCALE", dn, scale=8.0), g.vmath("SCALE", warp, scale=2.0)), scale=1.0, detail=8.0, rough=0.6)

    deep = g.ramp(g.maprange(cl, 0.42, 0.78, smooth=True), [(0.0, (0.0015, 0.003, 0.014)), (0.5, (0.008, 0.02, 0.085)), (0.85, (0.03, 0.055, 0.24)), (1.0, (0.06, 0.1, 0.38))])
    violet = g.ramp(g.maprange(cl2, 0.55, 0.88, smooth=True), [(0.0, (0, 0, 0)), (0.6, (0.07, 0.03, 0.17)), (1.0, (0.2, 0.09, 0.36))])
    magenta = g.ramp(g.maprange(g.math("MULTIPLY", cl, cl2), 0.36, 0.7, smooth=True), [(0.0, (0, 0, 0)), (1.0, (0.28, 0.1, 0.22))])
    base = g.vmath("ADD", deep, g.vmath("SCALE", violet, scale=g.math("ADD", g.math("MULTIPLY", band, 1.3), 0.3)))
    base = g.vmath("ADD", base, g.vmath("SCALE", magenta, scale=g.math("MULTIPLY", band, 0.6)))
    # galactic glow along the band
    base = g.vmath("ADD", base, g.vmath("SCALE", g.combine(0.22, 0.17, 0.4), scale=g.math("MULTIPLY", g.math("MULTIPLY", band, band), g.maprange(cl2, 0.45, 0.85))))
    # dust lanes cutting through the band
    dust_n, _ = g.noise(g.vmath("ADD", g.vmath("SCALE", dn, scale=5.5), g.vmath("SCALE", warp, scale=2.4)), scale=1.0, detail=9.0, rough=0.6)
    dust = g.maprange(dust_n, 0.52, 0.72, smooth=True)
    base = g.vmath("SCALE", base, scale=g.math("SUBTRACT", 1.0, g.math("MULTIPLY", g.math("MULTIPLY", dust, band), 0.8)))

    out = g.n("ShaderNodeBackground")
    nt.links.new(base, out.inputs["Color"])
    out.inputs["Strength"].default_value = 1.0
    o = g.n("ShaderNodeOutputWorld")
    nt.links.new(out.outputs[0], o.inputs["Surface"])
    return w


# ------------------------------------------------------------------ rendering helpers
def setup_render(w, h, samples):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    try:
        sc.view_settings.view_transform = "Raw"
    except Exception:
        sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    sc.render.image_settings.color_depth = "8"
    return sc


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def bake_disk():
    clear_scene()
    sc = bpy.context.scene
    val = bpy.data.node_groups  # unused; keep API explicit
    mode = {"v": 0.0}
    # two materials: one that outputs colour, one that outputs alpha as grey
    mat_rgb, _, _ = disk_material(0.0, "DiskRGB")
    mat_a, _, _ = disk_material(1.0, "DiskAlpha")
    bpy.ops.mesh.primitive_plane_add(size=1)
    pl = bpy.context.active_object
    pl.scale = (2, 1, 1)
    bpy.ops.object.transform_apply(scale=True)
    pl.data.materials.append(mat_rgb)
    cam_d = bpy.data.cameras.new("c")
    cam_d.type = "ORTHO"
    cam_d.ortho_scale = 2.0
    cam = bpy.data.objects.new("c", cam_d)
    sc.collection.objects.link(cam)
    cam.location = (0, 0, 3)
    sc.camera = cam
    sc.world = bpy.data.worlds.new("black")
    sc.world.use_nodes = False
    sc.world.color = (0, 0, 0)
    setup_render(SIZE, SIZE // 2, 1)
    sc.cycles.filter_width = 0.5
    paths = {}
    for name, m in (("rgb", mat_rgb), ("alpha", mat_a)):
        pl.data.materials[0] = m
        p = os.path.join(TEX, f"_disk_{name}.png")
        sc.render.filepath = p
        bpy.ops.render.render(write_still=True)
        paths[name] = p
    import numpy as np

    def load(path):
        im = bpy.data.images.load(path)
        im.colorspace_settings.name = "Non-Color"
        arr = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4)
        return im, arr

    im_rgb, rgb = load(paths["rgb"])
    im_a, a = load(paths["alpha"])
    rgb[:, 3] = a[:, 0]
    out_im = bpy.data.images.new("disk", im_rgb.size[0], im_rgb.size[1], alpha=True)
    out_im.colorspace_settings.name = "Non-Color"
    out_im.alpha_mode = "STRAIGHT"
    out_im.pixels.foreach_set(rgb.reshape(-1))
    out = os.path.join(TEX, "disk.png")
    out_im.filepath_raw = out
    out_im.file_format = "PNG"
    out_im.save()
    if "--keep" not in sys.argv:
        for p in paths.values():
            os.remove(p)
    print("DISK", out, os.path.getsize(out))


def bake_nebula():
    clear_scene()
    sc = bpy.context.scene
    sc.world = nebula_world()
    cam_d = bpy.data.cameras.new("pano")
    cam_d.type = "PANO"
    try:
        cam_d.panorama_type = "EQUIRECTANGULAR"
    except Exception:
        cam_d.cycles.panorama_type = "EQUIRECTANGULAR"
    cam = bpy.data.objects.new("pano", cam_d)
    sc.collection.objects.link(cam)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.camera = cam
    setup_render(SIZE, SIZE // 2, 4)
    sc.view_settings.view_transform = "Standard"
    sc.render.image_settings.file_format = "JPEG"
    sc.render.image_settings.quality = 92
    out = os.path.join(TEX, "nebula.jpg")
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print("NEBULA", os.path.getsize(out))


# ------------------------------------------------------------------ the editable BLACK_HOLE scene (.blend)
def build_scene():
    clear_scene()
    sc = bpy.context.scene
    col = bpy.data.collections.new("BLACK_HOLE")
    sc.collection.children.link(col)

    def link(o):
        col.objects.link(o)
        return o

    mat_disk, _, _ = disk_material(0.0, "AccretionDiskGas")
    for nd in mat_disk.node_tree.nodes:
        if nd.bl_idname == "ShaderNodeEmission":
            nd.inputs["Strength"].default_value = 0.45   # AgX preview exposure

    # event horizon: perfectly black, high-resolution sphere
    bpy.ops.mesh.primitive_uv_sphere_add(segments=128, ring_count=64, radius=1.0)
    eh = bpy.context.active_object
    eh.name = "EventHorizon"
    for p in eh.data.polygons:
        p.use_smooth = True
    black = bpy.data.materials.new("EventHorizonBlack")
    black.use_nodes = True
    n = black.node_tree.nodes
    n.clear()
    em = n.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (0, 0, 0, 1)
    o = n.new("ShaderNodeOutputMaterial")
    black.node_tree.links.new(em.outputs[0], o.inputs[0])
    eh.data.materials.append(black)
    for c in eh.users_collection:
        c.objects.unlink(eh)
    link(eh)

    # accretion disk: polar grid with UVs (u = angle, v = log radius), tilted like the reference
    def polar_disk(name, rin, rout, segs, rings, z=0.0):
        bm = bmesh.new()
        uvl = bm.loops.layers.uv.new("UVMap")
        grid = []
        L = math.log(rout / rin)
        for j in range(rings + 1):
            t = j / rings
            r = rin * math.exp(t * L)
            grid.append([bm.verts.new((r * math.cos(TAU * i / segs), r * math.sin(TAU * i / segs), z)) for i in range(segs + 1)])
        for j in range(rings):
            for i in range(segs):
                f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
                for lp, (uu, vv) in zip(f.loops, ((i / segs, j / rings), ((i + 1) / segs, j / rings), ((i + 1) / segs, (j + 1) / rings), (i / segs, (j + 1) / rings))):
                    lp[uvl].uv = (uu, vv)
        bm.to_mesh(me := bpy.data.meshes.new(name))
        bm.free()
        ob = bpy.data.objects.new(name, me)
        for p in me.polygons:
            p.use_smooth = True
        return ob

    disk = link(polar_disk("AccretionDisk", 3.0, 36.0, 256, 96))
    disk.data.materials.append(mat_disk)
    disk.rotation_euler = (math.radians(24), 0, math.radians(-28))

    inner = link(polar_disk("InnerDiskGlow", 2.9, 5.5, 192, 12, 0.01))
    gm = bpy.data.materials.new("InnerGlow")
    gm.use_nodes = True
    gnt = gm.node_tree
    gnt.nodes.clear()
    ge = gnt.nodes.new("ShaderNodeEmission")
    ge.inputs["Color"].default_value = (1.0, 0.93, 1.0, 1)
    ge.inputs["Strength"].default_value = 3.0
    gt = gnt.nodes.new("ShaderNodeTexCoord")
    gr = gnt.nodes.new("ShaderNodeValToRGB")
    gs = gnt.nodes.new("ShaderNodeSeparateXYZ")
    gnt.links.new(gt.outputs["UV"], gs.inputs[0])
    gnt.links.new(gs.outputs[1], gr.inputs["Fac"])
    gr.color_ramp.elements[0].color = (1, 1, 1, 1)
    gr.color_ramp.elements[1].color = (0, 0, 0, 1)
    tr = gnt.nodes.new("ShaderNodeBsdfTransparent")
    mx = gnt.nodes.new("ShaderNodeMixShader")
    gnt.links.new(gr.outputs["Color"], gnt.nodes.new("ShaderNodeRGBToBW").inputs[0])
    bw = [x for x in gnt.nodes if x.bl_idname == "ShaderNodeRGBToBW"][0]
    gnt.links.new(bw.outputs[0], mx.inputs[0])
    gnt.links.new(tr.outputs[0], mx.inputs[1])
    gnt.links.new(ge.outputs[0], mx.inputs[2])
    go = gnt.nodes.new("ShaderNodeOutputMaterial")
    gnt.links.new(mx.outputs[0], go.inputs[0])
    inner.data.materials.append(gm)
    inner.rotation_euler = disk.rotation_euler

    dust = link(polar_disk("OuterDiskDust", 14.0, 44.0, 192, 24, -0.02))
    dm = bpy.data.materials.new("OuterDust")
    dm.use_nodes = True
    dm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.03, 0.02, 0.08, 1)
    dm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    dust.data.materials.append(dm)
    dust.rotation_euler = disk.rotation_euler

    # lensing: the far side of the disk bends over and under the horizon (artistic arcs for the .blend;
    # the website computes the real bending with a ray tracer)
    for name, rad, tilt, strength in (("LensingHalo", 2.45, 90, 2.0), ("LensingArcs", 3.4, 90, 0.9), ("GravitationalDistortion", 5.5, 90, 0.35)):
        bpy.ops.curve.primitive_bezier_circle_add(radius=rad)
        c = bpy.context.active_object
        c.name = name
        c.data.bevel_depth = 0.035 if name != "GravitationalDistortion" else 0.012
        c.data.resolution_u = 96
        c.rotation_euler = (math.radians(tilt), 0, math.radians(-28))
        m = bpy.data.materials.new(name + "Mat")
        m.use_nodes = True
        nn = m.node_tree.nodes
        nn.clear()
        e = nn.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (0.82, 0.74, 1.0, 1)
        e.inputs["Strength"].default_value = strength
        oo = nn.new("ShaderNodeOutputMaterial")
        m.node_tree.links.new(e.outputs[0], oo.inputs[0])
        c.data.materials.append(m)
        for cc in c.users_collection:
            cc.objects.unlink(c)
        link(c)

    light = bpy.data.objects.new("BlackHoleLighting", bpy.data.lights.new("bh", "POINT"))
    light.data.energy = 4000
    light.data.color = (0.9, 0.82, 1.0)
    light.location = (0, 0, 0)
    link(light)

    sc.world = nebula_world()
    sc.world.name = "SpaceBackground"
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = 50
    cam = bpy.data.objects.new("Camera", cam_d)
    sc.collection.objects.link(cam)
    cam.location = (62, -78, 30)
    cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    setup_render(1280, 720, 24)
    sc.view_settings.view_transform = "AgX"
    sc.render.filepath = os.path.join(HERE, "preview.png")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "black_hole.blend"))
    bpy.ops.render.render(write_still=True)
    print("SCENE saved + preview rendered")


if __name__ == "__main__":
    which = [a for a in sys.argv if a in ("disk", "nebula", "scene")] or ["disk", "nebula", "scene"]
    if "disk" in which:
        bake_disk()
    if "nebula" in which:
        bake_nebula()
    if "scene" in which:
        build_scene()
