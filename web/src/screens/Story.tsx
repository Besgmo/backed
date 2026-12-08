// What a pass is, told by one pass while you scroll, then where the money goes
// under each of the three models.
import { useEffect, useRef, useState } from 'react';
import { SKINS, type Face } from '../pass/paint';
import { PassView } from '../pass/PassView';
import { StoryPass, type Scene3 } from '../pass/StoryPass';
import { supported } from '../pass/stage';
import { Mark, Reveal } from '../ui';

const STEPS = [
  { title: 'Pick a tier', text: 'Each campaign has up to four, and each has its own card: uncoated paper, sky acrylic, brushed steel, black foil.' },
  { title: 'It is minted as you pay', text: 'Send exactly the price. The realm mints your numbered pass in the same transaction, so there is no payment without one.' },
  { title: 'Claim with it', text: 'When a creator funds a drop, the passes that existed at that moment claim once. A claim punches the card.' },
  { title: 'Keep it, or pass it on', text: 'It opens perks in other realms, records what you backed, and can be sent to someone else with its unclaimed drops.' },
];

export function Story({ faces }: { faces: Face[] }) {
  const [step, setStep] = useState(0);
  const [cycle, setCycle] = useState(0);
  const [spins, setSpins] = useState(0);
  const root = useRef<HTMLElement>(null);
  const seen = useRef(false);

  // The section only exists once there is a campaign to show passes from.
  const shown = faces.length > 0;
  useEffect(() => {
    if (!root.current) return;
    const items = root.current.querySelectorAll<HTMLElement>('.story-step');
    const o = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.step));
    }, { rootMargin: '-48% 0px -48% 0px' });
    items.forEach((i) => o.observe(i));
    const near = new IntersectionObserver(([e]) => (seen.current = e.isIntersecting));
    near.observe(root.current);
    return () => {
      o.disconnect();
      near.disconnect();
    };
  }, [shown]);

  // On the first step the card runs through its materials.
  useEffect(() => {
    if (step !== 0) return;
    const t = setInterval(() => {
      if (!seen.current || document.hidden) return;
      setCycle((n) => n + 1);
      setSpins((n) => n + 1);
    }, 2200);
    return () => clearInterval(t);
  }, [step]);

  const choose = useRef(step);
  useEffect(() => {
    if (choose.current !== step) {
      choose.current = step;
      if (step !== 3) setSpins((n) => n + 1);
    }
  }, [step]);

  if (!faces.length) return null;
  const top = Math.min(2, faces.length - 1);
  const scene: Scene3 = {
    tier: step === 0 ? cycle % faces.length : top,
    holes: step === 2 ? 2 : step === 3 ? 2 : 0,
    back: step === 3,
    spins,
  };

  return (
    <section className="story" id="rules" ref={root}>
      <div className="wrap story-in">
        <div className="story-stage">
          {supported() ? <StoryPass faces={faces} scene={scene} /> : <PassView face={faces[top]} />}
          <div className="story-dots" aria-hidden="true">
            {STEPS.map((s, i) => <i key={s.title} className={i === step ? 'on' : ''} />)}
          </div>
        </div>
        <ol className="story-steps">
          {STEPS.map((s, i) => (
            <li key={s.title} className={`story-step${i === step ? ' on' : ''}`} data-step={i}>
              <h2>{s.title}</h2>
              <p>{s.text}</p>
              {i === 0 && (
                <ul className="materials">
                  {faces.map((f, n) => (
                    <li key={f.tierName} className={n === scene.tier && step === 0 ? 'on' : ''}>
                      <i className="swatch" style={{ background: SKINS[n].swatch }} />
                      {f.tierName}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const MODELS: { key: string; name: string; text: string; flow: [string, string, string]; back?: string }[] = [
  { key: 'goal', name: 'All or nothing', text: 'The realm holds every pledge until the deadline.', flow: ['You', 'Realm holds', 'Creator, if the goal is met'], back: 'Missed? Each backer takes theirs back.' },
  { key: 'flexible', name: 'Flexible', text: 'Every pledge is forwarded in the block that confirms it.', flow: ['You', 'Same block', 'Creator'], back: 'No refunds, and the page says so first.' },
  { key: 'charity', name: 'Charity', text: 'Any amount, with or without a thank-you pass.', flow: ['You', 'Same block', 'The cause'], back: 'No token, share or return comes with it.' },
];

export function Money() {
  return (
    <section className="money wrap" aria-labelledby="money-title">
      <Reveal><h2 id="money-title">Where your GNOT goes, said before you sign</h2></Reveal>
      <div className="money-grid">
        {MODELS.map((m, i) => (
          <Reveal key={m.key} delay={i * 80} className={`ticket ticket-${m.key}`}>
            <Mark size={44} color="currentColor" />
            <h3>{m.name}</h3>
            <p>{m.text}</p>
            <ol className="flow">
              {m.flow.map((f) => <li key={f}>{f}</li>)}
            </ol>
            <p className="ticket-foot">{m.back}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
