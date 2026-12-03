const { calculateMedicationStats } = require('./calculations');

const activeStages = new Set(['planned', 'prescription_received', 'ordered']);
const warningLevels = { good: 0, warning: 1, critical: 2 };

function isSuggestionHidden(medication, warningStatus) {
  return warningStatus !== 'good' &&
    warningLevels[warningStatus] <= warningLevels[medication.replenishment_dismissed_at_status];
}

/** Clear suppression at a relevant change, including between dashboard visits. */
async function resetSuggestionAfterChange(db, before, after, now = new Date()) {
  if (!before.replenishment_dismissed_at_status) return;
  const beforeStatus = calculateMedicationStats(before, now).warning_status;
  const afterStatus = calculateMedicationStats(after, now).warning_status;
  const stillHidden = isSuggestionHidden(before, beforeStatus) &&
    afterStatus !== 'good' && warningLevels[afterStatus] <= warningLevels[beforeStatus];
  const dismissal = stillHidden ? afterStatus : null;
  if (dismissal === before.replenishment_dismissed_at_status) return;
  await db.run('UPDATE medications SET replenishment_dismissed_at_status = ? WHERE id = ? AND user_id = ?',
    [dismissal, before.id, before.user_id]);
  after.replenishment_dismissed_at_status = dismissal;
}

module.exports = { activeStages, isSuggestionHidden, resetSuggestionAfterChange };
