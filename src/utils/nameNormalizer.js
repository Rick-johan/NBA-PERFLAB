/**
 * Utilitaire de normalisation et comparaison des noms de joueurs NBA.
 * Gère les accents, ponctuations, majuscules, suffixes (Jr., III...)
 * et les formats de noms raccourcis ou d'OCR.
 */

function normalizePlayerName(name) {
  if (!name || typeof name !== 'string') return '';

  return name
    .normalize('NFD') // Décompose les accents (ex: č -> c + caron)
    .replace(/[\u0300-\u036f]/g, '') // Supprime les diacritiques
    .toLowerCase()
    .replace(/\b(jr\.?|sr\.?|ii|iii|iv|v)\b/gi, '') // Supprime les suffixes
    .replace(/[^a-z0-9\s]/g, ' ') // Remplace les tirets, apostrophes, points par des espaces
    .replace(/\s+/g, ' ') // Réduit les espaces multiples
    .trim();
}

/**
 * Compare deux noms de joueurs pour vérifier s'il s'agit du même athlète.
 * Accepte les correspondances partielles (ex: "L. Doncic" et "Luka Doncic").
 */
function arePlayerNamesMatching(nameA, nameB) {
  const normA = normalizePlayerName(nameA);
  const normB = normalizePlayerName(nameB);

  if (!normA || !normB) return false;
  if (normA === normB) return true;

  const tokensA = normA.split(' ').filter(Boolean);
  const tokensB = normB.split(' ').filter(Boolean);

  if (tokensA.length === 0 || tokensB.length === 0) return false;

  // Si le nom de famille (dernier token) est identique
  const lastA = tokensA[tokensA.length - 1];
  const lastB = tokensB[tokensB.length - 1];

  if (lastA === lastB && lastA.length >= 3) {
    // Si l'un n'a que l'initiale du prénom
    const firstA = tokensA[0];
    const firstB = tokensB[0];
    if (firstA[0] === firstB[0]) return true;
    if (tokensA.some(t => tokensB.includes(t))) return true;
  }

  // Correspondance par inclusion directe
  if (normA.includes(normB) || normB.includes(normA)) return true;

  return false;
}

module.exports = {
  normalizePlayerName,
  arePlayerNamesMatching
};
