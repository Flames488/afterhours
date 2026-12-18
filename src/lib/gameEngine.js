export function validateCustomPrompt(text) {
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (trimmed.length < 5) return 'Add at least 5 characters.';
  if (trimmed.length > 180) return 'Keep prompts to 180 characters or fewer.';
  return '';
}

export function nextPlayerIndex(currentIndex, playerCount) {
  if (!Number.isInteger(playerCount) || playerCount < 1) return 0;
  if (!Number.isInteger(currentIndex) || currentIndex < 0) return 0;
  return (currentIndex + 1) % playerCount;
}

export function pickUnusedPrompt({ bank = [], custom = [], used = [], random = Math.random }) {
  const pool = [...bank, ...custom];
  const available = pool.filter((prompt) => !used.includes(prompt));
  if (available.length > 0) {
    const index = Math.floor(random() * available.length);
    return available[Math.min(index, available.length - 1)];
  }

  if (pool.length > 0) {
    const index = Math.floor(random() * pool.length);
    return pool[Math.min(index, pool.length - 1)];
  }

  return null;
}
