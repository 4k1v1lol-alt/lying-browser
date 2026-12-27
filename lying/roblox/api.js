/* globals ExtensionAPI, ExtensionCommon */
"use strict";
this.lying = class extends ExtensionAPI {
  getAPI(context) {
    const { Lying } = ChromeUtils.importESModule("chrome://lying/content/lying.sys.mjs");
    const { Stream } = ChromeUtils.importESModule("chrome://lying/content/stream.sys.mjs");
    return { lying: {
      getStream: async () => Stream.state(),
      pagesReady: async () => Stream.pagesReady(),
      onStream: new ExtensionCommon.EventManager({ context, name: "lying.onStream", register: fire => {
        const tell = () => fire.async(Stream.state());
        Stream.listeners.add(tell);
        return () => Stream.listeners.delete(tell);
      } }).api(),
      getLook: async () => Lying.robloxLook(),
      onLook: new ExtensionCommon.EventManager({ context, name: "lying.onLook", register: fire => {
        const tell = () => fire.async(Lying.robloxLook());
        Lying.listeners.add(tell);
        return () => Lying.listeners.delete(tell);
      } }).api(),
    } };
  }
};
