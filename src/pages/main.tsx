"use client";
import { useEffect, useRef, useState } from "react";
import ChatComponent from "#/components/chat";
import EventNotifications from "#/components/event-notifications";
import FileViewer from "#/components/file-viewer";
import Loader, { useLoader } from "#/components/global/loader";
import Notifications, {
  useNotifications,
} from "#/components/global/notifications";
import QRCodeScan from "#/components/global/qrcode-scan";
import Header from "#/components/header";
import InitialSetup from "#/components/initial-setup";
import SideOptions from "#/components/side-options";
import SidePages from "#/components/side-pages";
import Channels from "#/components/side-pages/channels";
import Connection from "#/components/side-pages/connection";
import Settings from "#/components/side-pages/settings";
import Authorization from "#/lib/authorization";
import { ChatProvider } from "#/lib/chat-context";
import Client from "#/lib/client";
import { ClientProvider } from "#/lib/client-context";
import { CryptoProvider } from "#/lib/crypto-contxt";
import * as m from "#/paraglide/messages.js";
import { Message } from "#/utils/message";

import styles from "./style.module.scss";

const loadClient = (auth: Authorization) =>
  new Promise<Client>((resolve) => {
    const client = new Client(auth);
    client.peer.on("Readied", () => {
      resolve(client);
      const url = new URL(location.href);
      const code = url.searchParams.get("code");
      if (code === null) return;

      client.peer.connectUsingCode(code).then(() => {
        url.searchParams.delete("code");
        window.history.replaceState({}, "", url);
      });
    });
  });

const Main: React.FC = () => {
  const loader = useLoader();
  const notifications = useNotifications();
  const [client, setClient] = useState<Client>();

  const isInitializing = useRef(false);

  useEffect(() => {
    if (isInitializing.current) return;
    isInitializing.current = true;

    const loading = loader.append();
    const message = notifications.append(
      new Message({
        type: Message.Type.ALERT,
        content: m.main_connection_initialization(),
      }),
    );

    Authorization.New()
      .then(loadClient)
      .then(setClient)
      .catch((err) => {
        console.error(err);
      })
      .finally(() => {
        loading.remove();
        message.remove();
      });
  }, [loader.append, notifications.append]);

  const sidePages = {
    [SidePages.PAGE_NAMES.CHANNELS]: <Channels />,
    [SidePages.PAGE_NAMES.CONNECTION]: <Connection />,
    [SidePages.PAGE_NAMES.SETTINGS]: <Settings />,
  };

  if (client) {
    return (
      <SidePages.Provider pages={sidePages}>
        <ClientProvider client={client}>
          <ChatProvider>
            <CryptoProvider>
              <QRCodeScan.Provider>
                <EventNotifications />
                <div className={styles.app}>
                  <Header />

                  <div className={styles.main}>
                    <ChatComponent />
                    <SidePages.Component />
                    <SideOptions />
                  </div>
                  <FileViewer />
                  <QRCodeScan.Component />
                  <InitialSetup />
                  <Notifications.Component />
                  <Loader.Component />
                </div>
              </QRCodeScan.Provider>
            </CryptoProvider>
          </ChatProvider>
        </ClientProvider>
      </SidePages.Provider>
    );
  }

  return (
    <div className={styles.app}>
      <Notifications.Component />
      <Loader.Component />
    </div>
  );
};

export default Main;
