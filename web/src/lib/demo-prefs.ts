// The presenter's choices, per device, kept in localStorage: the demo key, and whether Dev Panel
// personas sign in to the demo accounts in the database instead of staying sample personas.
const KEY_DEMO = "lummy:demo-key";
const KEY_ACCOUNTS = "lummy:demo-accounts";

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function write(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Private mode or storage blocked: the preference is simply lost, the app still runs.
  }
}

export const demoPrefs = {
  key: () => read(KEY_DEMO),
  setKey: (v: string) => write(KEY_DEMO, v.trim()),
  accountsOn: () => read(KEY_ACCOUNTS) === "1",
  setAccountsOn: (v: boolean) => write(KEY_ACCOUNTS, v ? "1" : ""),
};
