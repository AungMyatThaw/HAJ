import { logoStorage } from "../../domain/ports/logoStorage.js";
import { fileLogoStorage } from "../files/logoStorage.js";

// Plugs the real implementations into the ports used by this area.
export function wireAuth(): void {
  logoStorage.use(fileLogoStorage);
}
