// Fills the three report counts on the home page from the public report totals
function countWithStatus(countsByStatus, status) {
  const entry = countsByStatus.find((candidate) => candidate.status === status);
  return entry ? entry.count : 0;
}

function showCounts(countsByStatus) {
  const total = countsByStatus.reduce((sum, entry) => sum + entry.count, 0);
  document.getElementById('recordedCount').textContent = total;
  document.getElementById('inProgressCount').textContent = countWithStatus(countsByStatus, 'IN_PROGRESS');
  document.getElementById('resolvedCount').textContent = countWithStatus(countsByStatus, 'RESOLVED');
}

fetch('/api/stats')
  .then((response) => {
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }
    return response.json();
  })
  .then((statistics) => showCounts(statistics.countsByStatus))
  // The placeholders stay as they are, so the page still works without the numbers
  .catch((error) => console.error('Could not load report counts:', error));
