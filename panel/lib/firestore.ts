import "server-only";
import { Firestore } from "@google-cloud/firestore";

/** Cliente de la base (Firestore del proyecto alzatec). La llave de la cuenta panel-agenda va en PANEL_SA_KEY (JSON);
 *  sin ella el panel usa el archivo de demo. */
const g = globalThis as unknown as { __fs?: Firestore | null };

export function base(): Firestore | null {
  if (g.__fs === undefined) {
    const llave = process.env.PANEL_SA_KEY;
    if (!llave) g.__fs = null;
    else {
      const c = JSON.parse(llave);
      g.__fs = new Firestore({ projectId: c.project_id, credentials: { client_email: c.client_email, private_key: c.private_key }, ignoreUndefinedProperties: true, preferRest: true });
    }
  }
  return g.__fs;
}
