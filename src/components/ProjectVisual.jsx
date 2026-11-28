// Small looping, pure-CSS/SVG animations that hint at what each project is.
export default function ProjectVisual({ id }) {
  switch (id) {
    case 'keyblaze':
      return (
        <div className="pv pv-keyblaze" aria-hidden="true">
          <div className="pv-type"><span>the quick brown fox jumps over</span><i /></div>
          <div className="pv-lane"><b style={{ '--d': '5.2s' }} /><em>you</em></div>
          <div className="pv-lane"><b style={{ '--d': '6.4s' }} /><em>rival</em></div>
          <div className="pv-lane"><b style={{ '--d': '7.2s' }} /><em>rival</em></div>
        </div>
      )
    case 'sahayak':
      return (
        <div className="pv pv-sahayak" aria-hidden="true">
          <div className="pv-mic"><span /><span /><span /></div>
          <div className="pv-bars">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
          <p>आधार कार्ड बनवाना है</p>
        </div>
      )
    case 'luxe':
      return (
        <div className="pv pv-luxe" aria-hidden="true">
          <div className="cube">
            {['f', 'b', 'l', 'r', 't', 'u'].map((s) => <span key={s} className={`face ${s}`} />)}
          </div>
          <div className="price"><s>₹2,499</s> ₹1,999</div>
        </div>
      )
    case 'nelle':
      return (
        <div className="pv pv-nelle" aria-hidden="true">
          <pre>
            <span className="l1">&gt; open youtube</span>
            <span className="l2">&gt; what time is it</span>
            <span className="l3">&gt; search python tutorials</span>
          </pre>
          <div className="pv-wave">{Array.from({ length: 5 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
        </div>
      )
    case 'zoom':
      return (
        <div className="pv pv-zoom" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <i key={i} style={{ '--i': i }} />)}
          <u />
        </div>
      )
    default:
      return (
        <div className="pv pv-showcase" aria-hidden="true">
          <svg viewBox="0 0 220 100">
            <g className="shard s1"><path d="M20 50 L90 38 L96 50 L90 62 Z" /></g>
            <g className="shard s2"><path d="M96 50 L120 40 L150 46 L150 54 L120 60 Z" /></g>
            <g className="shard s3"><path d="M150 46 L200 50 L150 54 Z" /></g>
            <g className="shard s4"><path d="M90 38 L110 22 L118 30 L96 50 Z" /></g>
          </svg>
        </div>
      )
  }
}
