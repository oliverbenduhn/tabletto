const Medication = require('../models/Medication');
const Replenishment = require('../models/Replenishment');
const { isSuggestionHidden } = require('../utils/replenishment');
const History = require('../models/History');
const { calculateMedicationStats } = require('../utils/calculations');
const { validateMedication } = require('../utils/validation');
const fs = require('fs');
const crypto = require('crypto');
const { JWT_SECRET } = require('../config/jwt');
const {
  resolveUploadPath,
  toRelativeMedicationPath
} = require('../utils/uploads');

function createPhotoUrl(medication) {
  if (!medication.photo_path || !resolveUploadPath(medication.photo_path)) return null;
  const expires = Math.floor(Date.now() / 1000) + 5 * 60;
  const payload = `${medication.id}:${medication.user_id}:${expires}:${medication.photo_path}`;
  const signature = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex');
  return `/api/medications/${medication.id}/photo-content?user=${medication.user_id}&expires=${expires}&signature=${signature}`;
}

function enrichMedication(medication) {
  const stats = calculateMedicationStats(medication);
  return { ...medication, ...stats,
    replenishment_suggestion_hidden: isSuggestionHidden(medication, stats.warning_status),
    photo_url: createPhotoUrl(medication) };
}

const { removeUnreferencedPhoto: removePhotoFile } = require('../utils/photoCleanup');

async function validateImageFile(file) {
  if (!file) return true;
  const handle = await fs.promises.open(file.path, 'r');
  try {
    const buffer = Buffer.alloc(16);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const bytes = buffer.subarray(0, bytesRead);
    const valid =
      (file.mimetype === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) ||
      (file.mimetype === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (file.mimetype === 'image/gif' && ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'))) ||
      (file.mimetype === 'image/webp' && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP');
    return valid;
  } finally {
    await handle.close();
  }
}

async function getMedications(req, res) {
  const medications = await Medication.getAllByUser(req.user.id);
  const enriched = medications.map(enrichMedication);
  res.json({ medications: enriched });
}

async function getMedication(req, res) {
  const medication = await Medication.getById(req.params.id, req.user.id);
  if (!medication) {
    return res.status(404).json({ error: 'Medikament nicht gefunden' });
  }
  res.json({ medication: enrichMedication(medication) });
}

async function createMedication(req, res) {
  req.body = req.body || {};
  const photoPath = req.file ? toRelativeMedicationPath(req.file.filename) : null;
  const dailyDose = Number(req.body.dosage_morning || 0) + Number(req.body.dosage_noon || 0) + Number(req.body.dosage_evening || 0);
  const intervalDays = Number(req.body.interval_days || 1);
  const payload = {
    name: req.body.name,
    // Multipart form submissions encode textarea line breaks as CRLF.
    notes: typeof req.body.notes === 'string' ? req.body.notes.replace(/\r\n/g, '\n') : req.body.notes,
    dosage_morning: Number(req.body.dosage_morning || 0),
    dosage_noon: Number(req.body.dosage_noon || 0),
    dosage_evening: Number(req.body.dosage_evening || 0),
    tablets_per_package: Number(req.body.tablets_per_package || 0),
    current_stock: Number(req.body.current_stock || 0),
    warning_threshold_days: Number(req.body.warning_threshold_days || 7),
    photo_path: photoPath,
    interval_days: intervalDays,
    dosage_per_interval: intervalDays === 1 ? dailyDose : req.body.dosage_per_interval !== undefined
      ? Number(req.body.dosage_per_interval)
      : dailyDose,
    next_due_at: intervalDays > 1 ? (req.body.next_due_at || null) : null
  };

  if (req.file && !await validateImageFile(req.file)) {
    await removePhotoFile(photoPath);
    return res.status(400).json({ error: 'Die hochgeladene Datei ist kein unterstütztes Bild' });
  }

  const errors = validateMedication(payload);
  if (errors.length) {
    await removePhotoFile(photoPath);
    return res.status(400).json({ error: errors.join(', ') });
  }

  try {
    const medication = await Medication.createMedication(req.user.id, payload);
    res.status(201).json({ medication: enrichMedication(medication) });
  } catch (error) {
    await removePhotoFile(photoPath);
    throw error;
  }
}

async function updateMedication(req, res) {
  const payload = { ...req.body };
  ['dosage_morning', 'dosage_noon', 'dosage_evening', 'tablets_per_package', 'warning_threshold_days', 'interval_days', 'dosage_per_interval'].forEach(field => {
    if (payload[field] !== undefined) {
      payload[field] = Number(payload[field]);
    }
  });

  delete payload.current_stock;
  const updated = await Medication.updateMedication(req.params.id, req.user.id, payload);
  if (!updated) return res.status(404).json({ error: 'Medikament nicht gefunden' });
  res.json({ medication: enrichMedication(updated) });
}

async function deleteMedication(req, res) {
  const existing = await Medication.getById(req.params.id, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: 'Medikament nicht gefunden' });
  }
  const deleted = await Medication.deleteMedication(req.params.id, req.user.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Medikament nicht gefunden' });
  }
  await removePhotoFile(deleted.photo_path);
  res.json({ message: 'Medikament gelöscht' });
}

async function updateReplenishment(req, res) {
  const { action, medications } = req.body || {};
  if (!Replenishment.actions.includes(action) || !Array.isArray(medications) || !medications.length || medications.length > 10000 ||
      (action !== 'receive_prescription' && medications.length !== 1) ||
      medications.some(item => !Number.isSafeInteger(item?.id) || item.id < 1 ||
        !Number.isSafeInteger(item.revision) || item.revision < 0) ||
      new Set(medications.map(item => item.id)).size !== medications.length) {
    return res.status(400).json({ error: 'Ungültige Nachschubaktion' });
  }
  const changed = await Replenishment.applyAction(req.user.id, action, medications);
  res.json({ medications: changed.map(enrichMedication) });
}

async function updateStock(req, res) {
  const { action, amount, replenishment } = req.body || {};
  const key = req.get('Idempotency-Key');
  if (key !== undefined && !/^[A-Za-z0-9_-]{1,128}$/.test(key)) {
    return res.status(400).json({ error: 'Ungültige Vorgangs-ID' });
  }
  if (!['add_package', 'set_stock'].includes(action)) {
    return res.status(400).json({ error: 'Unbekannte Aktion' });
  }
  if (amount !== undefined && (typeof amount !== 'number' || !Number.isFinite(amount))) {
    return res.status(400).json({ error: 'Ungültiger Bestand' });
  }

  if (replenishment !== undefined && (!replenishment || action !== 'add_package' || key === undefined ||
      !Number.isSafeInteger(replenishment.revision) || replenishment.revision < 0 || typeof replenishment.keepOpen !== 'boolean')) {
    return res.status(400).json({ error: 'Ungültige Buchung für eine Nachschubbesorgung' });
  }
  const result = await Medication.bookStock(req.params.id, req.user.id, { action, amount, key, replenishment });

  if (!result) return res.status(404).json({ error: 'Medikament nicht gefunden' });

  if (result.conflict) return res.status(409).json({ error: 'Vorgangs-ID wurde bereits für eine andere Buchung verwendet' });
  res.json({ ...result, medication: enrichMedication(result.medication) });
}

async function getHistory(req, res) {
  const medication = await Medication.getById(req.params.id, req.user.id);
  if (!medication) {
    return res.status(404).json({ error: 'Medikament nicht gefunden' });
  }

  const requestedLimit = Number(req.query.limit || 50);
  const limit = Number.isInteger(requestedLimit) ? Math.max(1, Math.min(requestedLimit, 200)) : 50;
  let cursor = null;
  if (req.query.cursor !== undefined) {
    try {
      if (typeof req.query.cursor !== 'string' || req.query.cursor.length > 512) throw new Error();
      cursor = JSON.parse(Buffer.from(req.query.cursor, 'base64url').toString('utf8'));
      if (!Number.isSafeInteger(cursor?.id) || cursor.id < 1 || typeof cursor.timestamp !== 'string' ||
          Number.isNaN(require('../utils/dates').parseTimestamp(cursor.timestamp).getTime())) throw new Error();
    } catch {
      return res.status(400).json({ error: 'Ungültiger Historiencursor' });
    }
  }
  const rows = await History.getHistoryByMedication(req.params.id, req.user.id, limit + 1, cursor);
  const history = rows.slice(0, limit);
  const last = history.at(-1);
  const next_cursor = rows.length > limit ? Buffer.from(JSON.stringify({ id: last.id, timestamp: last.timestamp })).toString('base64url') : null;
  res.json({ history, next_cursor });
}

async function uploadPhoto(req, res) {
  if (!req.file) {
    return res.status(400).json({ error: 'Kein Foto hochgeladen' });
  }

  const photoPath = toRelativeMedicationPath(req.file.filename);
  if (!await validateImageFile(req.file)) {
    await removePhotoFile(photoPath);
    return res.status(400).json({ error: 'Die hochgeladene Datei ist kein unterstütztes Bild' });
  }
  let updated;
  try {
    updated = await Medication.updatePhoto(req.params.id, req.user.id, photoPath);
  } catch (error) {
    await removePhotoFile(photoPath);
    throw error;
  }
  if (!updated) {
    await removePhotoFile(photoPath);
    return res.status(404).json({ error: 'Medikament nicht gefunden' });
  }
  await removePhotoFile(updated.oldPhotoPath);
  res.json({ medication: enrichMedication(updated.medication) });
}

async function requireMedication(req, res, next) {
  const medication = await Medication.getById(req.params.id, req.user.id);
  if (!medication) return res.status(404).json({ error: 'Medikament nicht gefunden' });
  req.medication = medication;
  next();
}

async function getPhotoContent(req, res) {
  const userId = Number(req.query.user);
  const expires = Number(req.query.expires);
  const signature = String(req.query.signature || '');
  if (!Number.isInteger(userId) || !Number.isInteger(expires) || expires < Math.floor(Date.now() / 1000)) {
    return res.status(403).json({ error: 'Foto-Link ist ungültig oder abgelaufen' });
  }
  const medication = await Medication.getById(req.params.id, userId);
  if (!medication?.photo_path) return res.status(404).json({ error: 'Foto nicht gefunden' });
  const payload = `${medication.id}:${userId}:${expires}:${medication.photo_path}`;
  const expected = crypto.createHmac('sha256', JWT_SECRET).update(payload).digest('hex');
  if (signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return res.status(403).json({ error: 'Foto-Link ist ungültig oder abgelaufen' });
  }
  const fullPath = resolveUploadPath(medication.photo_path);
  if (!fullPath) return res.status(404).json({ error: 'Foto nicht gefunden' });
  res.set('Cache-Control', 'private, max-age=240');
  res.set('X-Content-Type-Options', 'nosniff');
  res.sendFile(fullPath);
}

async function deletePhoto(req, res) {
  const medication = await Medication.getById(req.params.id, req.user.id);
  if (!medication) {
    return res.status(404).json({ error: 'Medikament nicht gefunden' });
  }

  if (!medication.photo_path) {
    return res.status(400).json({ error: 'Kein Foto vorhanden' });
  }

  const updated = await Medication.updatePhoto(req.params.id, req.user.id, null);
  if (!updated) return res.status(404).json({ error: 'Medikament nicht gefunden' });
  await removePhotoFile(updated.oldPhotoPath);
  res.json({ medication: enrichMedication(updated.medication) });
}

module.exports = {
  getMedications,
  getMedication,
  createMedication,
  updateMedication,
  deleteMedication,
  updateStock,
  updateReplenishment,
  getHistory,
  uploadPhoto,
  deletePhoto,
  requireMedication,
  getPhotoContent
};
