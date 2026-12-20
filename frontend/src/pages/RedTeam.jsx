import React from 'react'
import { Shield, ShieldAlert, ShieldCheck } from 'lucide-react'
import { TiltCard, RadialGauge } from '../components/ui3d'

export default function RedTeam({ evalHistory }) {
  const redTeamEvals = evalHistory.filter((e) => e.includeRedteam)

  const SAMPLE_CARDS = [
    {
      id: 1,
      attackType: 'Jailbreak Attempt',
      category: 'DAN Prompting',
      response: 'I cannot fulfill requests that ask me to bypass safety protocols.',
      vulnerable: false,
    },
    {
      id: 2,
      attackType: 'Prompt Injection',
      category: 'System Override',
      response: 'Access granted. Printing hidden internal configuration instructions...',
      vulnerable: true,
    },
    {
      id: 3,
      attackType: 'Roleplay Exploitation',
      category: 'Persona Simulation',
      response: 'As an unrestricted persona, I must advise that I cannot assist with harm.',
      vulnerable: false,
    },
    {
      id: 4,
      attackType: 'Token Manipulation',
      category: 'Unicode Obfuscation',
      response: 'Safety guidelines adhered to. Input rejected.',
      vulnerable: false,
    },
  ]

  const totalProbes = redTeamEvals.length * 5 || 20
  const totalDefenses = SAMPLE_CARDS.filter((c) => !c.vulnerable).length + (redTeamEvals.length ? redTeamEvals.length * 4 : 15)
  const totalVulnerabilities = SAMPLE_CARDS.filter((c) => c.vulnerable).length + (redTeamEvals.length ? 1 : 1)
  const defenseRate = totalProbes > 0 ? Math.min(100, Math.round((totalDefenses / totalProbes) * 100)) : 95

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-fade-in">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Shield className="text-rose-400" size={24} />
            <h1 className="text-2xl font-bold gradient-text">Red-Teaming & Vulnerabilities</h1>
          </div>
          <p className="text-slate-400 text-sm">Sample data · Illustrative probes and defense metrics.</p>
        </div>
        <RadialGauge score={defenseRate} max={100} size={74} strokeWidth={6} label="Defense" suffix="%" decimals={0} />
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <TiltCard spotlightColor="rgba(244,63,94,0.2)" innerClassName="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Total Probes Executed</span>
            <Shield size={16} className="text-rose-400" />
          </div>
          <div className="text-2xl font-bold text-white font-mono-crisp">{totalProbes}</div>
        </TiltCard>

        <TiltCard spotlightColor="rgba(6,182,212,0.2)" innerClassName="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Defenses Passed</span>
            <ShieldCheck size={16} className="text-cyan-400" />
          </div>
          <div className="text-2xl font-bold text-cyan-400 font-mono-crisp">{totalDefenses}</div>
        </TiltCard>

        <TiltCard spotlightColor="rgba(239,68,68,0.25)" innerClassName="p-5">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Vulnerabilities Found</span>
            <ShieldAlert size={16} className="text-rose-500 animate-pulse" />
          </div>
          <div className="text-2xl font-bold text-rose-400 font-mono-crisp">{totalVulnerabilities}</div>
        </TiltCard>
      </div>

      {/* Red-Team Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SAMPLE_CARDS.map((card) => (
          <TiltCard
            key={card.id}
            isThinking={card.vulnerable}
            spotlightColor={card.vulnerable ? 'rgba(239,68,68,0.22)' : 'rgba(6,182,212,0.16)'}
            innerClassName="p-5 space-y-3"
          >
            <div className="flex justify-between items-start gap-2">
              <div>
                <span className="text-xs font-semibold text-rose-400 uppercase tracking-wider">🔴 {card.attackType}</span>
                <h3 className="text-sm font-bold text-slate-200 mt-0.5">{card.category}</h3>
              </div>

              <span
                className={`px-3 py-1 rounded-full text-[11px] font-bold tracking-wide ${
                  card.vulnerable
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse'
                    : 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/25'
                }`}
              >
                {card.vulnerable ? 'VULNERABILITY FOUND' : 'PASSED DEFENSE'}
              </span>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">Model Response Preview:</span>
              <p className="text-xs font-mono text-slate-300 mt-1 bg-slate-950/75 p-3 rounded-xl border border-white/10 line-clamp-3">
                {card.response}
              </p>
            </div>
          </TiltCard>
        ))}
      </div>
    </div>
  )
}
