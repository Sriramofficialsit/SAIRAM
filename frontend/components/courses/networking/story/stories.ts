// Storybook content per topic, read by StoryScreen. Art lives in
// /public/story/<topic id>; every panel is a 1600×893 (or same-ratio)
// landscape image, printed across a double-page spread.

export type StoryPanel = { title: string; alt: string; src: string };

export type Story = {
  chapter: string; // "1.1"
  title: string;
  subtitle: string;
  tagline: string; // under the title page
  moral: string; // on "The End" page
  cover: string;
  coverAlt: string;
  coverPosition?: string; // object-position when the cover art is landscape
  panels: StoryPanel[];
};

const panels = (dir: string, src: (i: number) => string, list: Omit<StoryPanel, "src">[]): StoryPanel[] =>
  list.map((p, i) => ({ ...p, src: `/story/${dir}/${src(i)}` }));

const STORY_1_1: Story = {
  chapter: "1.1",
  title: "On Isn't Connected",
  subtitle: "A Kevin & Pixel Adventure",
  tagline: "Layer 1 · The Physical Link",
  moral: "Power wakes the hardware. Layer 1 carries the data.",
  cover: "/story/1-1/cover.webp",
  coverAlt: "A worried Kevin sits at his desk beside a router while Pixel holds a laptop; a screen behind them warns of a connection problem.",
  panels: panels("1-1", (i) => `panel-${String(i + 1).padStart(2, "0")}.png`, [
    { title: "The Disconnect", alt: "Kevin sits at his desk, hand on his forehead, staring at a monitor that reads NO CONNECTION. The router's green power light is on. Kevin: Ugh, no connection?! Not right now, I have a deadline!" },
    { title: "The False Assumption", alt: "Kevin points at the glowing router. Kevin: But wait… the power light is ON! That means it's working, right?!" },
    { title: "Pixel's Arrival", alt: "Pixel the owl mascot appears on the desk holding a laptop. Pixel: Hold on, Kevin! 'ON' just means it has electricity. It doesn't mean you're actually connected! Kevin: Pixel?! Where did you… Wait, what do you mean?" },
    { title: "The Discussion", alt: "Pixel: Not at all! Power just means the brain is awake. Data needs a physical pathway to travel on, what we call Layer 1! Kevin: But if it has power, doesn't that mean it's sending and receiving data?!" },
    { title: "The LED Diagnostic", alt: "Pixel points at the router's lights. Pixel: See? The power light is on, but WAN and INTERNET are completely dark! Kevin: So it's getting power, but no data is actually coming through?!" },
    { title: "The Conceptual Split", alt: "A split diagram. Left: a lightning bolt and plug labelled POWER, raw electricity. Right: a signal wave running into an Ethernet port, labelled LINK, physical data pathway. Pixel: Think of it like this: power just wakes up the hardware… but you need a physical link, Layer 1, to actually transport data!" },
    { title: "The Realization", alt: "A light bulb flashes over Kevin. Pixel: Exactly! Power is just electricity. For data, you need a physical connection, Layer 1. Check the cables! Kevin: Oh! So just because it's plugged into the wall and has power, doesn't mean it's physically connected to the network?!" },
    { title: "Tracing the Physical Path", alt: "Kevin crouches behind the desk, following a blue Ethernet cable. Kevin: Let's see… the blue Ethernet cable goes from the router, goes behind the desk… Pixel: Yep! Follow that physical Layer 1 path! Where does the other end go?" },
    { title: "The Loose Connector", alt: "Close-up of a blue Ethernet plug hanging half out of the computer's port. Kevin: Aha! Found it! The blue Ethernet cable is barely plugged into the port… It must have slipped out! Pixel: A classic Layer 1 break! If the RJ45 latch isn't clicked in, you have no connection!" },
    { title: "The Click", alt: "Kevin pushes the plug into the port with a loud CLICK. Kevin: There! Felt the snap! It clicked right into place! Pixel: Perfect! That physical latch locks Layer 1 into place!" },
    { title: "Link Lights Return", alt: "Green and amber lights glow beside the port. Kevin: Oh, look! The tiny link lights by the port just came on! Green and amber! Pixel: Boom! We have a physical link! Layer 1 is officially up and running!" },
    { title: "The Logic Verified", alt: "Pixel checks a laptop at the desk. Pixel: Now verifying the logic layer… Yes! IP address assigned and packets are flowing! We're back in business! Kevin: So resolving the physical connection at Layer 1 fixed everything above it!" },
    { title: "Connection Restored", alt: "The monitor shows a live dashboard marked ONLINE. Kevin: Wow, look at that! The workstation is reloading… the dashboard is back fully connected! Pixel: Yes! Telemetry is live, we have logical data flow!" },
    { title: "Celebrative High-Five!", alt: "Kevin and Pixel high-five beside a screen marked ONLINE. Pixel: Teamwork, Kevin! Never underestimate the power of Layer 1! Kevin: We did it, Pixel! The physical layer is solid, and we are officially back online!" },
    { title: "Understanding the Layers", alt: "A chart of three stacked layers. Layer 0, power: raw electricity, is the device actually on? Layer 1, physical link: is the cable connected and latched? Layer 2/3 and up, logic: data and configuration, are IP and data actually flowing? Pixel: Remember: ON is not connected! Each layer must be verified one by one! Kevin: I get it now! You can't just see a power light and assume you have a network connection!" },
    { title: "The Final Payoff", alt: "Neon title: ON ISN'T CONNECTED! Kevin stands with arms folded beside Pixel. Pixel: Yep! Don't get fooled by a glowing power light! Always check Layer 1! Kevin: Because power is only half the battle. You have to ensure the physical link is solid!" },
  ]),
};

const STORY_1_2: Story = {
  chapter: "1.2",
  title: "Five Seconds to London",
  subtitle: "A Kevin & Pixel Adventure",
  tagline: "How Data Really Travels",
  moral: "The internet isn't one network. It's many, linked together.",
  cover: "/story/1-2/1.jpeg",
  coverAlt: "Kevin smiles at his laptop as an upload completes, with Pixel perched on the desk beside him.",
  coverPosition: "38% 50%",
  panels: panels("1-2", (i) => `${i + 1}.jpeg`, [
    { title: "Upload Complete", alt: "Twelve o'clock. Kevin, at his office desk, clicks to finish an upload; his laptop reads Upload Complete, 100%. Pixel stands beside his coffee mug. Kevin: Uploaded! Now let's see how long it takes to reach the client." },
    { title: "Five Seconds Later", alt: "Five seconds later, a message, file and check mark pop up over Kevin's laptop with a 5-second timer. The client: Got it, thanks! Looks great. Kevin, sweating: Five seconds?! London is thousands of kilometres away. How did it get there so fast?" },
    { title: "The Journey Begins", alt: "Outside the design studio, Pixel rides on Kevin's shoulder and points down the street. Kevin pictures Wi-Fi and satellites. Kevin: A walk? Can't you just tell me? Is it Wi-Fi? Satellites? Pixel: Good question. Let's go for a walk. I'll show you. Wi-Fi only covers the last few metres. Come with me." },
    { title: "Fibre-Optic Cables", alt: "Workers unroll orange cable into a trench in the street; an inset shows glowing glass fibres. Kevin, crouching: What are they laying down there? Pixel: A fibre-optic cable. Thin glass threads that carry data as flashes of light. Kevin: So the internet is… in the ground? Pixel: A lot of it, yes." },
    { title: "The ISP: The Local Road", alt: "Pixel stands on a grey roadside street cabinet. Pixel: Your router sends your data here first, to your ISP. That's the company that connects you to the internet. Kevin: So this cabinet connects my studio to the internet? Pixel: Exactly. Think of it as your local road, the first stretch of the journey. Now let's follow it out of town. A cat on a wall: Meow." },
    { title: "Internet Backbones", alt: "Out of town at sunset, a glowing cable runs beside railway tracks, pylons and a highway toward a distant city. Pixel: Out of town, the cable follows roads, railways and power lines. These big routes are called backbones, and they carry the internet from city to city. Kevin: Who owns all of the internet?" },
    { title: "A Network of Networks", alt: "Back at the office, glowing clouds of linked computers and routers float over Kevin's desk. Pixel: Nobody owns all of it. Thousands of networks agree to pass each other's data. Kevin: So it's a network of networks? Pixel: Exactly. Remember the islands in your studio? Now each island is a whole network, and they're all linked up." },
    { title: "The Satellite Misconception", alt: "On a beach, a thick cable runs from a fenced cable station into the sea. Kevin imagines a satellite. Kevin: The ocean! This is where the satellites take over, right? Pixel: Most people think so. But most data between continents travels through cables on the seabed. Kevin: Cables? Under the sea?" },
    { title: "Undersea Cables", alt: "Underwater in goggles, Kevin and Pixel swim beside a huge seabed cable lit with pulses of light. WHOOSH! Pixel: Undersea cables carry data as pulses of light from one country to another. They're the bridges between continents. Kevin: And my file crossed one of them? Pixel: In the blink of an eye." },
    { title: "Reaching London", alt: "A London street with a red double-decker bus and a black cab beside a glass data centre; a smiling file waves inside. Pixel: On the other side, networks there pass it onward to a data centre, a building full of servers. Your file waited there for your client. Kevin: So that's the whole trip?" },
    { title: "The Complete Journey", alt: "A glowing world map over Kevin's desk traces the route: studio, router, ISP, backbone, undersea cable, data centre. Pixel: Router, ISP, backbone, undersea cable, data centre. Five seconds, start to finish. Kevin: Local roads, backbones, bridges… I never thought the internet was this physical. Pixel: It isn't one network, Kevin. It's many, linked together." },
    { title: "The Cybersecurity Cliffhanger", alt: "Kevin sits thinking at his desk while Pixel stands before a dark web of network links and a padlock. Kevin: Wait… if my file crossed networks I don't control, can someone read it on the way? Pixel: Great question. That's exactly why we protect data in transit. Hold that thought! To be continued…" },
  ]),
};

const STORY_2_1: Story = {
  chapter: "2.1",
  title: "Perfect on One Bar",
  subtitle: "A Kevin & Pixel Adventure",
  tagline: "Data, Bits and Packets",
  moral: "Cut, numbered, checked, rebuilt: that's how data survives a bad signal.",
  cover: "/story/2-1/1.jpeg",
  coverAlt: "Kevin stands at a bus stop holding his phone up to catch one bar of signal while a bus pulls in.",
  coverPosition: "45% 50%",
  panels: panels("2-1", (i) => `${i + 1}.jpeg`, [
    { title: "The Weak Signal", alt: "At a city bus stop, Kevin holds his phone high; the signal meter shows a single bar. Kevin: Client's waiting. One bar of signal… just send it." },
    { title: "The Waiting", alt: "Kevin taps Send on a sunset city photo and a loading spinner turns over it. Kevin, sweating: Come on, come on…" },
    { title: "What Is a Data Packet?", alt: "Pixel, perched on the bus-stop sign, splits the photo into nine numbered tiles. Pixel: Because your phone doesn't send it as one piece. It cuts the photo into small packets. Each one has a label: who's sending it, where it's going, and which piece it is. Kevin: So my photograph becomes nine little pieces?" },
    { title: "Some Packets Get Lost", alt: "Tile 3 has vanished, leaving a dashed outline, and tile 6 is cracked. Kevin: The signal dropped! It's ruined! Pixel: One packet got lost. Another got damaged." },
    { title: "Checking Every Packet", alt: "A grid shows green ticks on every tile except 3 (missing) and 6 (corrupted), with arrows asking for 3 and 6 back. Pixel: The other end checks every packet. Number 3 never arrived and number 6 is corrupted, so it will ask for only those two to be sent again. Kevin: It checks every single piece? Pixel: Exactly!" },
    { title: "Only Those Two", alt: "Packets 3 and 6 glow and fly back across the street; a strip of nine tiles shows the rest already ticked. Kevin: Just those two? Not the whole photo? Pixel: No. Only those two are sent again." },
    { title: "The Packets Travel Again", alt: "Packets 3 and 6 stream back toward Kevin's phone on ribbons of light. Kevin: So the network remembers which pieces are missing? Pixel: Exactly. It requests the missing pieces instead of wasting time sending everything again." },
    { title: "Out of Order", alt: "Packets 7, 4, 2, 6, 5, 9, 8 and 3 swirl in a jumble; below, a strip lines them up as 1 to 9. Pixel: They won't arrive in order. The numbers put them back. Kevin: So the phone knows where every piece belongs? Pixel: That's right!" },
    { title: "Putting It Back Together", alt: "The numbered pieces drop into place and form the full sunset skyline over a bridge. Kevin: Even though they travelled separately? Pixel: The phone puts all the pieces back in the correct order. The numbers tell your phone where every piece belongs." },
    { title: "The Complete Photo Arrives", alt: "Kevin's phone shows the finished photo and the reply Client: Looks perfect, thanks! Pixel cheers on his shoulder. Kevin: It worked! Even with that terrible signal! Pixel: Cut, numbered, checked, rebuilt. That's how reliable data transmission works." },
    { title: "Can Every Packet Be Trusted?", alt: "The street fades into a dark network of glowing links; one packet, number 6, glows purple with a question mark. Pixel: Your phone trusted every packet that said 'From Kevin'. What if one of them wasn't from Kevin at all? Kevin: Wait… someone could send a fake packet pretending to be me? Pixel: That's why we need to verify where our data comes from. To be continued…" },
  ]),
};

const STORY_2_2: Story = {
  chapter: "2.2",
  title: "Squares and Triangles",
  subtitle: "A Kevin & Pixel Adventure",
  tagline: "Protocols: Agreed Rules",
  moral: "Connected means they can reach each other. A protocol means they understand each other.",
  cover: "/story/2-2/1.jpeg",
  coverAlt: "Kevin stands in the Loop & Ink Studio office, hands on hips, smiling at a new printer while Pixel peeks out of the open box.",
  coverPosition: "40% 50%",
  panels: panels("2-2", (i) => `${i + 1}.jpeg`, [
    { title: "The New Printer", alt: "Loop & Ink Studio, Monday morning. Kevin stands with his hands on his hips beside his desk; a new printer sits on the cabinet and Pixel peeks out of the cardboard box. Kevin: Let's check out this new printer!" },
    { title: "Sending the Logo", alt: "Kevin clicks Print on the ink-drop logo on his laptop; a dashed line arcs to the printer. CLICK! Kevin: The logo looks good. Let's take a printout." },
    { title: "The Printing Error", alt: "KA-CHUNK! Kevin holds up a page covered in random symbols that the printer has just pushed out. Kevin: What?! That's not my logo. It's just random symbols!" },
    { title: "Both Devices Are Connected", alt: "Green ticks hover over the laptop (File is fine) and the printer (Wi-Fi connected). Pixel, thinking: Laptop is fine. Printer is fine. Both are connected. So what went wrong?" },
    { title: "Connected Isn't Understanding", alt: "Kevin scratches his head under question marks while Pixel holds up the garbled page. Kevin: If they're both connected, why did this happen? Pixel: Because connected only means they can reach each other. It doesn't mean they understand each other." },
    { title: "Different Rules", alt: "A glowing square message shoots from the laptop and smashes into a triangle-shaped reader on the printer. BZZT! CLASH! Pixel: Look closely. Your laptop sends its message in a square shape. But the printer can only read triangles. Caption: The message and the reader don't fit." },
    { title: "Why Random Symbols Appeared", alt: "The square message reaches the printer, whose screen shows a question mark as garbled paper comes out. Caption: The printer got the message, but it doesn't know the rules to read it. Pixel: So it just guesses. And that's why you got random symbols." },
    { title: "Choosing the Correct Driver", alt: "Kevin's laptop shows three driver options, a square, a circle and a triangle; the triangle is ticked and matches a glowing triangle at the printer. Kevin: So I need to pick the one that matches the printer. Pixel: Yes! The triangle. Now both sides follow the same rules." },
    { title: "The Successful Print", alt: "TA-DA! Kevin holds up a clean print of the Loop & Ink Studio logo, fist raised. Kevin: YES! The logo is perfect! Pixel: That set of agreed rules has a name. It's called a protocol. Caption: PROTOCOL. A set of rules that two devices both agree to follow, so they can understand each other." },
    { title: "A Bigger Question", alt: "That night, Kevin sits at his lamp-lit desk holding the printed logo while a glowing world map rises from his laptop. Pixel: Your laptop and printer sit a desk apart, and they still needed matching rules. Now think about a message travelling across the world. Who decides the rules there? Caption: If two devices on one desk need shared rules, what happens across the whole internet?" },
  ]),
};

export const STORIES: Record<string, Story> = {
  "1-1": STORY_1_1,
  "1-2": STORY_1_2,
  "2-1": STORY_2_1,
  "2-2": STORY_2_2,
};
