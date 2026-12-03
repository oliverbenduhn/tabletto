const { withTransaction } = require('../config/database');
const { calculateMedicationStats } = require('../utils/calculations');
const { isSuggestionHidden } = require('../utils/replenishment');

const transitions = {
  plan: { from: [null], to: 'planned' },
  receive_prescription: { from: [null, 'planned'], to: 'prescription_received' },
  undo_prescription: { from: ['prescription_received'], to: 'planned' },
  order: { from: ['prescription_received'], to: 'ordered' },
  undo_order: { from: ['ordered'], to: 'prescription_received' },
  finish: { from: ['planned', 'prescription_received', 'ordered'], to: null }
};

function conflict() {
  return Object.assign(new Error('Der Nachschubstatus hat sich geändert. Bitte versuche es erneut.'), { status: 409 });
}

/** Apply one action to all selected medications or leave all of them unchanged. */
async function applyAction(userId, action, items) {
  return withTransaction(async db => {
    const medications = [];
    const now = new Date();
    for (const { id, revision } of items) {
      const row = await db.get('SELECT * FROM medications WHERE id = ? AND user_id = ?', [id, userId]);
      if (!row) throw Object.assign(new Error('Medikament nicht gefunden'), { status: 404 });
      if (row.replenishment_revision !== revision) throw conflict();
      const stage = row.replenishment_stage;
      const transition = transitions[action];
      if (transition) {
        if (!transition.from.includes(stage)) throw conflict();
        row.replenishment_stage = transition.to;
        row.replenishment_dismissed_at_status = null;
      } else {
        const { warning_status: warningStatus } = calculateMedicationStats(row, now);
        if (stage !== null || warningStatus === 'good') throw conflict();
        if (action === 'hide') {
          if (isSuggestionHidden(row, warningStatus)) throw conflict();
          row.replenishment_dismissed_at_status = warningStatus;
        } else {
          row.replenishment_dismissed_at_status = null;
        }
      }
      row.replenishment_revision += 1;
      await db.run(`UPDATE medications SET replenishment_stage = ?, replenishment_dismissed_at_status = ?,
        replenishment_revision = ? WHERE id = ? AND user_id = ?`,
      [row.replenishment_stage, row.replenishment_dismissed_at_status, row.replenishment_revision, id, userId]);
      medications.push(row);
    }
    return medications;
  });
}

module.exports = { applyAction, actions: [...Object.keys(transitions), 'hide', 'restore'] };
