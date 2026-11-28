// All copy on the site. Sourced from the owner's GitHub (profile README, old portfolio, repo READMEs) and resume.
export const profile = {
  name: 'Rohan Jaswara',
  role: 'BCA AI & ML student · Full-stack & creative developer',
  tagline: 'Built for speed. Finished by hand.',
  location: 'Bardhaman, West Bengal, India',
  email: 'rohanjaswara88@gmail.com',
  github: 'https://github.com/rohanjaswara88-art',
  linkedin: 'https://www.linkedin.com/in/rohan-jaswara-29849943a',
  resume: `${import.meta.env.BASE_URL}Rohan_Jaswara_Resume.pdf`,
  open: 'Open to internships, learning opportunities and freelance work',
}

export const about = {
  kicker: 'One builder. The whole build.',
  lead: 'I build apps people can actually use, then test them and ship them.',
  body: [
    'I’m a BCA student specialising in AI and machine learning, based in Bardhaman, West Bengal. I build full-stack web apps, interactive 3D sites and AI tools, from a Hindi voice assistant to a live multiplayer typing game.',
    'Every project is a question: can this make someone’s day a little easier? I learn something new with each one.',
  ],
  stats: [
    { n: '1st', l: 'year of BCA (AIML)' },
    { n: '6', l: 'projects built & shipped' },
    { n: 'SDE', l: 'the dream: software developer' },
  ],
}

export const projects = [
  {
    no: '01', key: 'keyblaze', title: 'Keyblaze', year: '2026', tag: 'Full-stack · Live multiplayer',
    text: 'A typing speed test that grew into a full-stack app: accounts, leaderboards and live multiplayer races where the server owns the clock and rejects impossible speeds.',
    stack: ['Node', 'Express', 'PostgreSQL', 'Socket.IO', 'Docker', 'CI'],
    stat: '70 automated tests',
    live: 'https://keyblaze.onrender.com', code: 'https://github.com/rohanjaswara88-art/keyblaze',
  },
  {
    no: '02', key: 'sahayak', title: 'Sahayak', year: '2026', tag: 'Hindi voice assistant',
    text: 'Speak in Hindi, listen in Hindi. A voice guide that walks people through government tasks, such as Aadhaar, PAN and passport, one simple step at a time.',
    stack: ['JavaScript', 'Web Speech', 'Hindi voice'],
    stat: '8 guides · Hindi + English',
    live: 'https://rohanjaswara88-art.github.io/sahayak-ai-assistant/', code: 'https://github.com/rohanjaswara88-art/sahayak-ai-assistant',
  },
  {
    no: '03', key: 'luxe', title: 'LUXE TECH', year: '2026', tag: 'E-commerce · 3D',
    text: 'An electronics storefront with a product viewer, zoom, a working cart and a rotatable 3D model you can drag around.',
    stack: ['Vite', 'Three.js', 'JavaScript'],
    stat: 'Live cart + 3D viewer',
    live: 'https://lux-techh.netlify.app/', code: 'https://github.com/rohanjaswara88-art/luxe-tech',
  },
  {
    no: '04', key: 'nelle', title: 'Nelle AI', year: '2026', tag: 'Python voice assistant',
    text: 'A voice assistant that listens to your commands and replies by speech: it opens websites, searches Google and YouTube and tells the time, with tested command matching.',
    stack: ['Python', 'SpeechRecognition', 'pytest'],
    stat: 'Voice in, voice out',
    code: 'https://github.com/rohanjaswara88-art/nelle-AI',
  },
  {
    no: '05', key: 'zoom', title: 'Zoom-through portfolio', year: '2026', tag: 'Live 3D sky · AI guide',
    text: 'My earlier portfolio: a zoom-through site over a live 3D sky, with an animated 3D guide who tours it for you out loud.',
    stack: ['Three.js', 'GSAP', 'Blender', 'Kokoro TTS'],
    stat: 'Animated 3D guide',
    live: 'https://rohanjaswara88-art.github.io/portfolio/', code: 'https://github.com/rohanjaswara88-art/portfolio',
  },
  {
    no: '06', key: 'showcase', title: 'dynamic.showcase', year: '2026', tag: 'Scroll storytelling · WebGL',
    text: 'A scroll-driven fantasy showcase: four weapons drawn in pure SVG that pull themselves apart, each in its own shader world.',
    stack: ['React', 'GSAP', 'WebGL', 'Lenis'],
    stat: 'Zero image files',
    live: 'https://rohanjaswara88-art.github.io/dynamic-showcase/', code: 'https://github.com/rohanjaswara88-art/dynamic-showcase',
  },
]

export const skills = [
  { title: 'Languages', items: ['JavaScript', 'Python', 'SQL', 'HTML & CSS'] },
  { title: 'Backend', items: ['Node.js', 'Express', 'PostgreSQL', 'Socket.IO', 'REST APIs'] },
  { title: 'Frontend & 3D', items: ['React', 'Three.js', 'GSAP', 'Vite', 'GLSL', 'Blender'] },
  { title: 'Tooling', items: ['Git & GitHub', 'GitHub Actions', 'Docker', 'Render', 'Neon', 'pytest'] },
]

export const steps = [
  { no: '01', title: 'Brief', text: 'I listen first, then map your goal, your audience and what the site must do in its first five seconds.' },
  { no: '02', title: 'Build', text: 'Working prototypes in the browser from week one, so you judge real motion instead of static mockups.' },
  { no: '03', title: 'Launch', text: 'Tested on real phones, compressed and tuned to hold 60 fps, then handed over with clean documentation.' },
]

export const resume = {
  kicker: 'Resume',
  education: { degree: 'Bachelor of Computer Applications, AI & ML', school: 'Brainware University', when: 'Expected 2030' },
  cert: { name: 'Gen AI Tools', by: 'FutureSkills Prime · MeitY–NASSCOM', note: 'Certificate of Participation · 05/11/2026' },
  learning: 'Learning now: machine learning, and adding an AI typing coach to Keyblaze',
}

export const contact = {
  title: 'Ready to start?',
  text: 'Open to internships, learning opportunities and freelance projects. I reply within two days.',
}
