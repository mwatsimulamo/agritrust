/**
 * dataMock.js
 * Simule l'envoi de récoltes à la "blockchain Celo".
 * Fournit :
 *  - sendHarvest(payload) -> Promise<{id, timestamp, product, qty}>
 *  - local queue management (queueHarvest, getQueued, removeFromQueue)
 *  - saveLocalRecord / getLocalHistory
 */
const dataMock = (function () {
  const QUEUE_KEY = 'at_queue_harvests_v1';
  const HISTORY_KEY = 'at_history_v1';

  function _getQueue() {
    try { return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]'); } catch (e) { return []; }
  }
  function _setQueue(q) { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); }
  function _getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { return []; }
  }
  function _setHistory(h) { localStorage.setItem(HISTORY_KEY, JSON.stringify(h)); }

  function queueHarvest(payload) {
    const q = _getQueue();
    const item = Object.assign({}, payload, { _queuedAt: Date.now() });
    q.push(item);
    _setQueue(q);
    return item;
  }

  function getQueued() {
    return _getQueue();
  }

  function removeFromQueue(queuedAt) {
    const q = _getQueue().filter(item => item._queuedAt !== queuedAt);
    _setQueue(q);
  }

  function saveLocalRecord(tx) {
    const h = _getHistory();
    h.unshift(tx);
    if (h.length > 200) h.pop();
    _setHistory(h);
  }

  function getLocalHistory() {
    return _getHistory();
  }

  // Simulated network / blockchain send
  function sendHarvest({ product, qty, photo }) {
    // returns a promise that resolves to a fake tx object after a delay
    return new Promise((resolve, reject) => {
      // simulate some network / gas delay
      const delay = 700 + Math.round(Math.random() * 800);
      setTimeout(() => {
        // simulate occasional failure
        if (Math.random() < 0.04) {
          return reject(new Error('Simulated network error'));
        }
        // build fake tx id
        const id = 'CELO-' + Math.random().toString(36).slice(2, 10).toUpperCase();
        const tx = {
          id,
          product,
          qty,
          photo: !!photo,
          timestamp: Date.now(),
          status: 'confirmed',
          note: 'Mock tx (Celo)'
        };
        resolve(tx);
      }, delay);
    });
  }

  return {
    queueHarvest,
    getQueued,
    removeFromQueue,
    saveLocalRecord,
    getLocalHistory,
    sendHarvest
  };
})();
