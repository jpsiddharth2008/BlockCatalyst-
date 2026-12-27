// The only file that talks to the login service. Nothing is connected yet, so both calls
// report "not connected" and send nothing. See README, "Connect real accounts".
const ACCOUNT = {
  connected: Boolean(CONFIG.accounts),
  async register(details) { return { connected: false }; },
  async login(email, password) { return { connected: false }; }
};
