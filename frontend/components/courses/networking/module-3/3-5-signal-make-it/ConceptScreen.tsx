"use client";

import { Icon } from "@/components/Icon";
import { StepTracker } from "@/components/courses/networking/shared/StepTracker";
import { StageContinue } from "@/components/courses/networking/shared/StageContinue";
import { DataTable, Figure, SecHead, SectionIndex, Takeaway } from "@/components/courses/networking/shared/concept-kit";
import "@/components/courses/networking/shared/concept.css";

// Content adapted from the supplied Networking_3_5_viz 1.html.
const SECTIONS = [
  { id: "media", n: "01", kicker: "Transmission media", title: "Electricity, light, or radio" },
  { id: "distance", n: "02", kicker: "Signal strength", title: "Will the signal make it?" },
  { id: "noise", n: "03", kicker: "Interference", title: "Beat the noise" },
  { id: "wireless", n: "04", kicker: "Wireless links", title: "Range, speed, and walls" },
  { id: "security", n: "05", kicker: "Protecting the link", title: "Stop the listener" },
];

export default function ConceptScreen({ topicId = "3-5", continueHref, tracker }: {
  topicId?: string;
  continueHref: string;
  tracker: { label: string; exitHref: string; xp: number };
}) {
  return <div className="tc-page">
    <StepTracker current="concept" topicSlug={topicId} progressPct={20} {...tracker} />
    <section className="tc-hero-band"><div className="tc-hero"><div>
      <div className="tc-pill"><i />Technical concept · Topic 3.5</div>
      <h1 className="disp tc-h1">Will the <span className="grad">signal make it?</span></h1>
      <p className="tc-lead">Choose a medium, a distance and the surroundings, then send eight bits. Watch the signal fade with distance, meet interference, and reach anyone listening.</p>
      <ul className="tc-meta"><li><Icon name="ic-list" size={15} />5 sections</li><li><Icon name="ic-zap" size={15} />3 transmission media</li><li><Icon name="ic-eye" size={15} />Interactive simulation next</li></ul>
    </div>
    <svg viewBox="0 0 420 250" role="img" aria-label="Copper carries electricity, fibre carries light, and wireless carries radio waves" style={{ width:"100%", height:"auto" }}>
      {[{ y:55, label:"Copper · electricity", color:"#e08a2c" }, { y:125, label:"Fibre · light", color:"#28b8f4" }, { y:195, label:"Wireless · radio", color:"#1764ed" }].map((row, i) => <g key={row.label}>
        <text x="210" y={row.y-20} textAnchor="middle" fontSize="14" fontWeight="700" fill="#17315f">{row.label}</text>
        <path d={`M60 ${row.y}H360`} stroke={row.color} strokeWidth="4" strokeDasharray={i===2 ? "7 9" : undefined} />
        <circle cx="60" cy={row.y} r="12" fill="#fff" stroke={row.color} strokeWidth="3" />
        <circle cx="360" cy={row.y} r="12" fill="#fff" stroke={row.color} strokeWidth="3" />
        <circle cx={140+i*60} cy={row.y} r="7" fill={row.color} />
      </g>)}
    </svg></div></section>
    <div className="tc-wrap"><div className="tc-layout">
      <SectionIndex items={SECTIONS} />
      <article className="tc-article">
        <section className="tc-sec" id="media"><SecHead {...SECTIONS[0]} />
          <p className="tc-p">The medium carries a signal between the sender and receiver. The visualization compares guided, wired links with unguided radio links.</p>
          <DataTable head={["Medium", "Signal", "Options in the simulation"]} rows={[
            ["Copper", "Electricity", "Cat 5e, Cat 6, Cat 6a, Cat 8; UTP or STP twisted pair"],
            ["Fibre", "Light", "Multimode or single-mode fibre, with SFP transceivers"],
            ["Wireless", "Radio waves", "Bluetooth and Wi-Fi at 2.4, 5, or 6 GHz"]
          ]} />
        </section>
        <section className="tc-sec" id="distance"><SecHead {...SECTIONS[1]} />
          <p className="tc-p">Signals weaken with distance: this is attenuation. Watch the strength curve as the bits travel. In this model, the receiver needs at least 20% to read a bit.</p>
          <Figure n={1} title="Compare the links in the uploaded simulation" note="Signal percentages and radio ranges are illustrative. Real links are measured in decibels; reach depends on the equipment and surroundings.">
            <DataTable head={["Link", "Reach shown"]} rows={[
              ["Cat 5e / Cat 6 / Cat 6a", "100 m channel; the available speed depends on the category and distance"],
              ["Cat 8", "30 m at 25 or 40 Gbps"],
              ["Multimode OM4", "About 400 m at 10 Gbps"],
              ["Single-mode", "10 km with the model’s 10GBASE-LR link"]
            ]} />
          </Figure>
          <p className="tc-p">Try connecting two buildings <b>5 km</b> apart. Compare copper, multimode fibre, and single-mode fibre. Read both the outcome banner and the receiver’s signal card.</p>
        </section>
        <section className="tc-sec" id="noise"><SecHead {...SECTIONS[2]} />
          <p className="tc-p">Electrical noise can corrupt bits on copper. Twisting helps cancel interference; a grounded shield blocks more of it. Light is not electrical, so fibre is immune to electromagnetic interference.</p>
          <p className="tc-p">At <b>90 m</b>, choose copper, UTP, and electrical noise. Send the bits, then try STP or fibre. Compare the readable, corrupted, and too-weak counts. The model spreads corrupted bits across the eight-bit demonstration.</p>
        </section>
        <section className="tc-sec" id="wireless"><SecHead {...SECTIONS[3]} />
          <p className="tc-p">The upload models a range-versus-speed tradeoff between Wi-Fi bands. Walls shorten the usable range, while other radios and microwave ovens can disturb the crowded 2.4 GHz band.</p>
          <p className="tc-p">With clear surroundings at <b>40 m</b>, send on Wi-Fi 6 GHz, then on 2.4 GHz. In the simulation, the first is out of range and the second succeeds. Add thick walls and compare again. These are teaching scenarios, not guaranteed real-world range limits.</p>
          <p className="tc-p">Bluetooth provides another short-range example for small devices. The inspector shows the selected technology, signal type, modeled reach, and interference.</p>
        </section>
        <section className="tc-sec" id="security"><SecHead {...SECTIONS[4]} />
          <p className="tc-p">Enable the eavesdropper. Copper and fibre require physical access to the cable; wireless can be overheard by a listener in radio range.</p>
          <DataTable head={["Defence", "What the simulation demonstrates"]} rows={[
            ["None", "A listener who can capture the signal can read the unencrypted data."],
            ["Link monitoring", "A cable tap may trigger an alert, but the listener may already have copied data. Passive radio listening sends nothing back."],
            ["Encryption", "The listener may capture the bits, but they remain scrambled without the key."]
          ]} />
          <p className="tc-p">Try wireless at <b>10 m</b> with monitoring, then encryption. Compare the listener’s result. Repeat on copper and fibre to see how the physical access and detection examples differ.</p>
        </section>
        <Takeaway>Choose a medium that reaches the destination and tolerates its surroundings. Monitoring can reveal some problems; encryption protects the data even when a listener captures the signal.</Takeaway>
      </article>
    </div></div>
    <footer className="tc-foot"><div className="tc-foot-next"><span>Up next</span><b>Visualize</b></div>
      <StageContinue topicId={topicId} stage="concept" href={continueHref} style={{ background:"linear-gradient(120deg,#1d4ed8,#1739a8)", color:"#fff" }}>Continue to Visualize <Icon name="ic-arrow" size={15} /></StageContinue>
    </footer>
  </div>;
}
