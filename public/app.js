'use strict';

const buttons = document.querySelectorAll('button[data-choice]');
const status = document.querySelector('#status');
const catsCount = document.querySelector('#cats-count');
const dogsCount = document.querySelector('#dogs-count');

async function requestVotes(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) throw new Error('Vote request failed');
  const { cats, dogs } = await response.json();
  catsCount.textContent = cats;
  dogsCount.textContent = dogs;
}

function setVotingEnabled(enabled) {
  buttons.forEach((button) => { button.disabled = !enabled; });
}

async function loadVotes() {
  try {
    await requestVotes('/api/votes');
    status.textContent = '';
  } catch {
    status.textContent = 'Could not load the totals. You can still try voting.';
  } finally {
    setVotingEnabled(true);
  }
}

buttons.forEach((button) => {
  button.addEventListener('click', async () => {
    setVotingEnabled(false);
    const choice = button.dataset.choice;
    try {
      await requestVotes('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ choice })
      });
      status.textContent = `Vote for ${choice} recorded.`;
    } catch {
      status.textContent = 'Could not confirm your vote. Refresh to check the totals.';
    } finally {
      setVotingEnabled(true);
    }
  });
});

loadVotes();
