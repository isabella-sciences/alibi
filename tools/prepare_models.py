"""Reduce a verified local MuJoCo Menagerie tree to simulation XML and display meshes."""

import shutil
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

import mujoco as mj

ROOT = Path("alibi_robotics/models")


def prepare(src, short):
    panda = short == "panda"
    root = ET.parse(src / (short + ".xml"))
    target = ROOT / short
    target.mkdir(parents=True, exist_ok=True)
    shutil.copy(src / "LICENSE", target / "LICENSE")
    for body in root.iter("body"):
        for g in body.findall("geom"):
            if g.get("class") == "visual":
                body.remove(g)
    for mesh in root.findall("asset/mesh"):
        filename = mesh.get("file")
        name = mesh.get("name", Path(filename).stem)
        if root.find(f".//geom[@mesh='{name}']") is None:
            root.find("asset").remove(mesh)
        else:
            (target / "assets").mkdir(exist_ok=True)
            shutil.copy(src / "assets" / filename, target / "assets" / filename)
    opt = root.find("option")
    opt.set("timestep", "0.002")
    opt.set("integrator", "implicitfast")
    ET.SubElement(opt, "flag", warmstart="disable")
    world = root.find("worldbody")
    sensors = ET.SubElement(root.getroot(), "sensor")
    if panda:
        for body in root.iter("body"):
            body.set("gravcomp", "1")
        hand = root.find(".//body[@name='hand']")
        ET.SubElement(
            hand,
            "geom",
            name="pin",
            type="box",
            size=".014 .014 .061",
            pos="0 0 .134",
            contype="2",
            conaffinity="4",
            friction=".48 .001 .0001",
            solref=".006 1",
        )
        ET.SubElement(hand, "site", name="tip", type="box", pos="0 0 .195", size=".025 .025 .024")
        ET.SubElement(sensors, "framepos", name="xyz", objtype="site", objname="tip")
        ET.SubElement(sensors, "touch", name="normal", site="tip")
        for side in [-1, 1]:
            ET.SubElement(
                world,
                "geom",
                name=f"rim{side}",
                type="box",
                pos=f".48 {side * 0.16} .138",
                size=".158 .139 .06",
                contype="4",
                conaffinity="2",
                friction="1.15 .001 .001",
                solref=".006 1",
            )
    else:
        for motor in root.findall("actuator/motor"):
            motor.tag = "position"
            motor.set("kp", "88")
            motor.set("kv", "3")
            motor.set("forcerange", "-23.7 23.7" if motor.get("class") != "knee" else "-45 45")
            motor.set("ctrllimited", "false")
        for name in ("FL", "FR", "RL", "RR"):
            leg = root.find(f".//body[@name='{name}_calf']")
            ET.SubElement(leg, "site", name=name + "_pad", pos="-.002 0 -.213", size=".045")
            ET.SubElement(sensors, "touch", name=name + "_load", site=name + "_pad")
        ET.SubElement(
            world,
            "geom",
            name="slope",
            type="plane",
            size="5 3 .1",
            priority="2",
            condim="3",
            friction=".86 .003 .001",
            euler="0 .3490658504 0",
        )
    ET.indent(root, space="  ")
    root.write(target / "model.xml", encoding="unicode")
    return mj.MjModel.from_xml_path(str(target / "model.xml"))


if __name__ == "__main__":
    for sub, key in [("franka_emika_panda", "panda"), ("unitree_go2", "go2")]:
        source = Path(sys.argv[1]) / sub
        m = prepare(source, key)
        print(key, m.ngeom, m.nq, m.nu, m.nsensordata)
