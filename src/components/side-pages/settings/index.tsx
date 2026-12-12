import type React from "react";
import { useEffect, useState } from "react";
import type { ChatEvent } from "#/lib/chat";
import { useChat } from "#/lib/chat-context";
import type { FileManagerEvent } from "#/lib/file-transfer/manager";
import DBChatStorage from "#/lib/storage/indexed-db";
import * as m from "#/paraglide/messages.js";

import Select from "./select";
import styles from "./style.module.scss";

const Settings: React.FC = () => {
  const chat = useChat();
  const fileManager = chat.fileManager;
  const [chatStorageNames, setChatStorageNames] = useState(
    chat.chatStorageNames,
  );
  const [fileStorageNames, setFileStorageNames] = useState(
    fileManager.fileStorageNames,
  );

  const [chatStorage, setChatStorage] = useState(chat.chatStorageName);
  const [fileStorage, setFileStorage] = useState(fileManager.fileStorageName);

  useEffect(() => {
    const chatStorageChangedHandler = (e: ChatEvent<"ChatStorageChanged">) => {
      const { storageName } = e.detail;
      setChatStorage(storageName);
    };

    const chatStorageAppendedHandler = (
      e: ChatEvent<"ChatStorageAppended">,
    ) => {
      const { storageName } = e.detail;
      setChatStorageNames((names) => [...names, storageName]);
    };

    const chatStorageRemovedHandler = () => {
      setChatStorageNames(chat.chatStorageNames);
    };

    const fileStorageChangedHandler = (
      e: FileManagerEvent<"FileStorageChanged">,
    ) => {
      const { fileStorageName } = e.detail;
      setFileStorage(fileStorageName);
    };

    const fileStorageAppendedHandler = (
      e: FileManagerEvent<"FileStorageAppended">,
    ) => {
      const { fileStorageName } = e.detail;
      setFileStorageNames((names) => [...names, fileStorageName]);
    };

    const fileStorageRemovedHandler = () => {
      setFileStorageNames(fileManager.fileStorageNames);
    };

    chat.on("ChatStorageChanged", chatStorageChangedHandler);
    chat.on("ChatStorageAppended", chatStorageAppendedHandler);
    chat.on("ChatStorageRemoved", chatStorageRemovedHandler);
    fileManager.on("FileStorageChanged", fileStorageChangedHandler);
    fileManager.on("FileStorageAppended", fileStorageAppendedHandler);
    fileManager.on("FileStorageRemoved", fileStorageRemovedHandler);

    return () => {
      chat.off("ChatStorageChanged", chatStorageChangedHandler);
      chat.off("ChatStorageAppended", chatStorageAppendedHandler);
      chat.off("ChatStorageRemoved", chatStorageRemovedHandler);
      fileManager.off("FileStorageChanged", fileStorageChangedHandler);
      fileManager.off("FileStorageAppended", fileStorageAppendedHandler);
      fileManager.off("FileStorageRemoved", fileStorageRemovedHandler);
    };
  }, [chat, fileManager]);

  const handleChangeChatStorage = (v: string) => {
    chat.setChatStorage(v);
  };

  const handleChangeFileStorage = (v: string) => {
    fileManager.setFileStorage(v);
  };

  const handleIndexedDBClearClientData = () => {
    const storage = chat.getChatStorage(DBChatStorage.NAME);
    if (storage) {
      (storage as DBChatStorage).clearClientData().catch(console.error);
    }
  };

  const handleIndexedDBClearAllData = () => {
    const storage = chat.getChatStorage(DBChatStorage.NAME);
    if (storage) {
      (storage as DBChatStorage)
        .clearAllData()
        .then(() => {
          chat.removeChatStorage(DBChatStorage.NAME);
          fileManager.removeFileStorage(DBChatStorage.NAME);
        })
        .catch(console.error);
    }
    DBChatStorage.forceUpdateOnNext();
  };

  return (
    <div className={styles.settings}>
      <div className={styles.settings_option}>
        <div className={styles.settings_label}>
          {m.settings_storage_message()}
        </div>
        <Select
          key="message"
          options={chatStorageNames}
          value={chatStorage}
          onUpdate={handleChangeChatStorage}
        />
      </div>

      <div className={styles.settings_option}>
        <div className={styles.settings_label}>{m.settings_storage_file()}</div>
        <Select
          key="file"
          options={fileStorageNames}
          value={fileStorage}
          onUpdate={handleChangeFileStorage}
        />
      </div>

      <div className={styles.settings_option}>
        <div className={styles.settings_label}>{m.settings_indexeddb()}</div>
        <button
          className={styles.settings_button}
          onClick={handleIndexedDBClearClientData}
        >
          {m.settings_clear_indexed_client()}
        </button>
        <button
          className={styles.settings_button}
          onClick={handleIndexedDBClearAllData}
        >
          {" "}
          {m.settings_clear_indexed_all()}
        </button>
      </div>
    </div>
  );
};

export default Settings;
