/* Interactive Cloud Operating System Workspaces (`os-workspaces.js`)
 * Modular barrel re-exporting the isolated workspaces for all 4 applications:
 *  1. Agency Desktop Cloud OS -> ./workspace-agency.js
 *  2. RN Field Companion Mobile App -> ./workspace-rn.js
 *  3. PCW Field & Job Portal Mobile App -> ./workspace-pcw.js
 *  4. Client & Family Care Portal App -> ./workspace-client.js
 *  Common helpers & Clinical Avatar -> ./workspace-common.js
 */

export {
  renderNurseRachelAvatarSVG,
  renderTabScreenGallery,
} from "./workspace-common.js";

export { renderAgencyWorkspace } from "./workspace-agency.js";
export { renderRNMobileWorkspace } from "./workspace-rn.js";
export { renderPCWMobileWorkspace } from "./workspace-pcw.js";
export { renderClientMobileWorkspace } from "./workspace-client.js";
