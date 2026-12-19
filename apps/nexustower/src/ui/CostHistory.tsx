import type { CostSummary } from '../types';
import { formatMonth, formatUsd } from '../types';

interface Props {
  title: string;
  cost: CostSummary;
  /** Détail du mois en cours par étage (Direction). */
  byFloor?: { name: string; usd: number }[];
  onClose: () => void;
}

/** Fenêtre « suivi des coûts » : mois en cours, histogramme des 12 derniers mois, détail par étage. */
export function CostHistory({ title, cost, byFloor, onClose }: Props) {
  const months = cost.history.slice().reverse(); // du plus ancien au plus récent
  const max = Math.max(...months.map((m) => m.usd), 0.01);
  const past = cost.history.slice(1).filter((m) => m.usd > 0);
  const avg = past.length ? past.reduce((a, m) => a + m.usd, 0) / past.length : null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="costs" role="dialog" aria-modal="true" aria-label={`Coûts · ${title}`} onClick={(e) => e.stopPropagation()}>
        <header className="costs__head">
          <div>
            <strong>Coûts · {title}</strong>
            <span>Estimation au tarif de l'API Claude</span>
          </div>
          <button className="btn btn--icon" onClick={onClose} aria-label="Fermer">✕</button>
        </header>
        <div className="costs__body">
          <div className="costs__now">
            <span>{formatMonth(cost.currentMonth)} · en cours</span>
            <b>{formatUsd(cost.month)}</b>
            {avg !== null && <small>Moyenne des mois précédents : {formatUsd(avg)}</small>}
          </div>

          <div className="costs__chart" role="img" aria-label="Coût par mois sur 12 mois">
            {months.map((m) => (
              <div key={m.month} className={`costs__bar${m.month === cost.currentMonth ? ' is-current' : ''}`} title={`${formatMonth(m.month)} : ${formatUsd(m.usd)}`}>
                <i style={{ height: `${Math.max(2, (m.usd / max) * 100)}%`, opacity: m.usd ? 1 : 0.25 }} />
                <span>{formatMonth(m.month).slice(0, 3)}</span>
              </div>
            ))}
          </div>

          <table className="costs__table">
            <thead><tr><th>Mois</th><th>Coût</th></tr></thead>
            <tbody>
              {cost.history.map((m) => (
                <tr key={m.month} className={m.month === cost.currentMonth ? 'is-current' : ''}>
                  <td>{formatMonth(m.month)}{m.month === cost.currentMonth ? ' (en cours)' : ''}</td>
                  <td>{m.usd ? formatUsd(m.usd) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {byFloor && byFloor.length > 0 && (
            <>
              <h4>Détail de {formatMonth(cost.currentMonth)} par étage</h4>
              <table className="costs__table">
                <tbody>
                  {byFloor.map((f) => (
                    <tr key={f.name}>
                      <td>{f.name}</td>
                      <td>{formatUsd(f.usd)} <em>{cost.month ? Math.round((f.usd / cost.month) * 100) : 0} %</em></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <p className="costs__note">
            Calculé à partir des jetons enregistrés dans les sessions Claude Code, au tarif public de l'API. Avec un
            abonnement Claude, ce n'est pas une facture : c'est ce que le travail aurait coûté à l'API. Le compteur
            du mois repart de zéro le 1er de chaque mois.
          </p>
        </div>
      </section>
    </div>
  );
}
