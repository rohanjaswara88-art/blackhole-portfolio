"""Builds the one-page resume PDF served by the site (public/Rohan_Jaswara_Resume.pdf).

Facts come from the owner's previous resume and public GitHub repositories
(keyblaze, sahayak-ai-assistant, luxe-tech, nelle-AI, portfolio, dynamic-showcase, blackhole-portfolio, waste-time).
Run:  python resume/build_resume.py
"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether

OUT = os.environ.get("RESUME_OUT") or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "Rohan_Jaswara_Resume.pdf")

INK = colors.HexColor("#1a1a24")
DIM = colors.HexColor("#5a5a6e")
ACC = colors.HexColor("#5b46d6")

S = {
    "name": ParagraphStyle("name", fontName="Helvetica-Bold", fontSize=22, leading=24, textColor=INK),
    "role": ParagraphStyle("role", fontName="Helvetica", fontSize=10.5, leading=13, textColor=ACC),
    "contact": ParagraphStyle("contact", fontName="Helvetica", fontSize=8.4, leading=11, textColor=DIM),
    "h": ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=8.8, leading=11, textColor=ACC, spaceBefore=7, spaceAfter=2),
    "p": ParagraphStyle("p", fontName="Helvetica", fontSize=8.6, leading=11.2, textColor=INK),
    "proj": ParagraphStyle("proj", fontName="Helvetica-Bold", fontSize=9, leading=11.4, textColor=INK, spaceBefore=3),
    "stack": ParagraphStyle("stack", fontName="Helvetica-Oblique", fontSize=7.9, leading=10, textColor=DIM),
    "b": ParagraphStyle("b", fontName="Helvetica", fontSize=8.4, leading=10.8, textColor=INK, leftIndent=9, bulletIndent=0),
}


def link(url, text=None):
    return f'<a href="https://{url}" color="#5b46d6">{text or url}</a>'


def bullets(items):
    return [Paragraph(t, S["b"], bulletText="•") for t in items]


def project(title, url, stack, items):
    head = f"{title}" + (f"  ·  {link(url)}" if url else "")
    return KeepTogether([Paragraph(head, S["proj"]), Paragraph(stack, S["stack"]), *bullets(items)])


story = [
    Paragraph("Rohan Jaswara", S["name"]),
    Paragraph("Software Developer Intern &nbsp;·&nbsp; Web, Full-Stack &amp; AI", S["role"]),
    Spacer(1, 2),
    Paragraph(
        "Bardhaman, West Bengal, India &nbsp;·&nbsp; rohanjaswara88@gmail.com &nbsp;·&nbsp; 6294971862<br/>"
        + link("linkedin.com/in/rohan-jaswara-29849943a") + " &nbsp;·&nbsp; " + link("github.com/rohanjaswara88-art")
        + " &nbsp;·&nbsp; " + link("rohanjaswara88-art.github.io/blackhole-portfolio", "portfolio"),
        S["contact"],
    ),
    HRFlowable(width="100%", thickness=0.6, color=colors.HexColor("#cfcce6"), spaceBefore=5, spaceAfter=0),

    Paragraph("SUMMARY", S["h"]),
    Paragraph(
        "First-year BCA (AI &amp; ML) student who builds full-stack web apps, interactive 3D sites and AI tools, tests them and ships them to "
        "real users. Built <b>Keyblaze</b>, a typing-test platform with accounts, leaderboards and live multiplayer races (Node, Postgres, "
        "Socket.IO, Docker, CI), plus a Hindi voice assistant for government tasks, a 3D storefront, a Python voice assistant, a ray-traced black-hole portfolio and an immersive 3D museum site. "
        "Looking for a software developer or web development internship anywhere in India (remote, hybrid or on-site) to learn on real "
        "projects and contribute from day one.",
        S["p"],
    ),

    Paragraph("EDUCATION", S["h"]),
    Table(
        [[Paragraph("<b>Bachelor of Computer Applications, AI &amp; ML</b> &nbsp;·&nbsp; Brainware University", S["p"]),
          Paragraph("Expected 2030", ParagraphStyle("r", parent=S["p"], alignment=2))]],
        colWidths=[None, 30 * mm],
        style=TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]),
    ),

    Paragraph("SKILLS", S["h"]),
    Paragraph("<b>Languages:</b> JavaScript, TypeScript, Python, SQL, HTML, CSS", S["p"]),
    Paragraph("<b>Backend:</b> Node.js, Express, PostgreSQL, Socket.IO, REST APIs", S["p"]),
    Paragraph("<b>Frontend &amp; 3D:</b> React, Three.js / React Three Fiber, GSAP, Vite, WebGL / GLSL shaders, Blender", S["p"]),
    Paragraph("<b>Tooling:</b> Git, GitHub, GitHub Actions, Docker, Render, Neon, pytest", S["p"]),
    Paragraph("<b>Strengths:</b> interactive UI, animation, responsive layouts, testing, shipping to production", S["p"]),

    Paragraph("PROJECTS", S["h"]),
    project(
        "Keyblaze: full-stack typing test with live multiplayer", "keyblaze.onrender.com",
        "Node.js, Express, PostgreSQL (Neon), Socket.IO, Docker, GitHub Actions &nbsp;·&nbsp; code: github.com/rohanjaswara88-art/keyblaze",
        [
            "Built a REST API with accounts (scrypt-hashed passwords, HttpOnly cookie sessions) and leaderboards using one SQL window-function query.",
            "Real-time races over Socket.IO where the server owns the clock and rejects impossible speeds (anti-cheat).",
            "70 automated tests and GitHub Actions CI with a Docker smoke test against a real Postgres; deployed with Docker on Render, database on Neon.",
        ],
    ),
    project(
        "Waste Time: immersive 3D museum website", "rohanjaswara88-art.github.io/waste-time",
        "React, TypeScript, Three.js / R3F, GSAP, Lenis, WebGL2 / GLSL &nbsp;·&nbsp; code: github.com/rohanjaswara88-art/waste-time",
        [
            "Scroll-driven site with a halftone-print landing: a cursor swipe wipes the print to reveal the real 3D watch, which heals back over 10 seconds.",
            "Four lazy-loaded 3D rooms from CC0 scans in one shared WebGL canvas that sleeps off screen, plus a cellular-automaton sand table and a page-long SVG pen line drawn by scroll.",
            "Tuned for phones (three quality tiers, about 160 KB gzipped main bundle) and deployed with GitHub Actions; designed and directed by me, built with Claude Code.",
        ],
    ),
    project(
        "Sahayak: Hindi voice assistant for government tasks", "rohanjaswara88-art.github.io/sahayak-ai-assistant",
        "JavaScript, Web Speech API, recorded Hindi voice clips",
        [
            "Lets people speak and listen in Hindi (or English) and guides them one simple step at a time through 8 documents, such as Aadhaar, PAN, passport and voter ID.",
            "Matches Hindi, English and Hinglish commands to guides; built with big icons and minimal screens so first-time users can follow along; no install needed.",
        ],
    ),
    project(
        "LUXE TECH: interactive electronics storefront", "lux-techh.netlify.app",
        "JavaScript, Vite, Three.js &nbsp;·&nbsp; code: github.com/rohanjaswara88-art/luxe-tech",
        [
            "Responsive storefront with a drag-to-rotate product viewer, zoom, a finish selector and a working cart; a rotatable Three.js 3D model; production build on every push.",
        ],
    ),
    project(
        "Nelle AI: Python voice assistant", "github.com/rohanjaswara88-art/nelle-AI",
        "Python, SpeechRecognition, pyttsx3, pytest",
        ["Listens to spoken commands and replies by speech: opens websites, searches Google and YouTube and tells the time, with tested command matching."],
    ),
    project(
        "Black-hole portfolio: scroll journey around a ray-traced black hole", "rohanjaswara88-art.github.io/blackhole-portfolio",
        "React, Vite, GSAP ScrollTrigger, Lenis, raw WebGL2 / GLSL, Blender (Cycles) &nbsp;·&nbsp; code: github.com/rohanjaswara88-art/blackhole-portfolio",
        [
            "Wrote a real-time ray tracer in GLSL (gravitational lensing, Doppler beaming, bloom) with a gas disk baked in Blender; adapts its resolution to hold smooth frame rates on laptop GPUs.",
            "Built a \"genie\" effect in plain JS and CSS: each chapter pours out of the black hole like a macOS Dock window and is drawn back in on scroll, fully reversible because it is a pure function of scroll time.",
                    ],
    ),
    project(
        "Earlier creative sites: dynamic.showcase and a zoom-through 3D portfolio", "github.com/rohanjaswara88-art",
        "React, Three.js, GSAP, WebGL, Blender, Kokoro TTS",
        [
            "dynamic.showcase: four SVG weapons that pull themselves apart on scroll, each in its own shader world. Zoom-through portfolio: a live 3D sky with an animated guide who tours the site out loud.",
        ],
    ),

    Paragraph("CERTIFICATIONS", S["h"]),
    Paragraph("Gen AI Tools, FutureSkills Prime (MeitY-NASSCOM), Certificate of Participation, 05/11/2026 &nbsp;·&nbsp; Certificate ID 26051196340", S["p"]),
]

doc = SimpleDocTemplate(
    OUT, pagesize=A4, leftMargin=15 * mm, rightMargin=15 * mm, topMargin=12 * mm, bottomMargin=10 * mm,
    title="Rohan Jaswara - Resume", author="Rohan Jaswara",
)
doc.build(story)
print("resume", OUT, os.path.getsize(OUT))
