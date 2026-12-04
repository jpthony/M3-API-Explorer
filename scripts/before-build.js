'use strict';

// L'application n'a aucune dépendance runtime externe (uniquement Node.js natif + Electron).
// Retourner false évite le rebuild/scan inutile de node_modules lors du packaging Windows.
module.exports = async () => false;
