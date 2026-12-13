import { contextBridge, ipcRenderer } from "electron";
import { closeChannel, requestChannel, responseChannel, validRequest, type ExplorerBridge } from "./bridge.js";

export function exposeExplorerBridge() {
    if (!process.isMainFrame) return;
    const bridge: ExplorerBridge = {
        send(request) {
            if (!validRequest(request)) return false;
            ipcRenderer.send(requestChannel, request);
            return true;
        },
        subscribe(listener) {
            const receive = (_event: Electron.IpcRendererEvent, response: unknown) => {
                listener(response);
            };
            ipcRenderer.on(responseChannel, receive);
            return () => {
                ipcRenderer.off(responseChannel, receive);
            };
        },
        close() {
            ipcRenderer.send(closeChannel);
        },
    };
    contextBridge.exposeInMainWorld("uidex", bridge);
}
