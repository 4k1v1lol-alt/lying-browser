/* globals ExtensionAPI, ExtensionCommon */
"use strict";
this.lying = class extends ExtensionAPI {
  getAPI(context) {
    const { Lying } = ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");
    return { lying: {
      getLook: async () => Lying.robloxLook(),
      onLook: new ExtensionCommon.EventManager({ context, name: "lying.onLook", register: fire => {
        const tell = () => fire.async(Lying.robloxLook());
        Lying.listeners.add(tell);
        return () => Lying.listeners.delete(tell);
      } }).api(),
    } };
  }
};
