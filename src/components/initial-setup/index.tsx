import type React from "react";
import { useEffect, useState } from "react";
import Select from "#/components/side-pages/settings/select";
import type { ChatEvent } from "#/lib/chat";
import { useChat } from "#/lib/chat-context";
import type { FileManagerEvent } from "#/lib/file-transfer/manager";
import * as m from "#/paraglide/messages.js";

import styles from "./style.module.scss";

const InitialSetup: React.FC = () => {
  const chat = useChat();
  const { fileManager } = chat;
  const [visible, setVisible] = useState(true);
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

    const chatStorageRemovedHandler = (e: ChatEvent<"ChatStorageRemoved">) => {
      const { storageName } = e.detail;
      setChatStorageNames(chat.chatStorageNames);

      setChatStorage((name) =>
        name === storageName ? chat.chatStorageName : name,
      );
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

    const fileStorageRemovedHandler = (
      e: FileManagerEvent<"FileStorageRemoved">,
    ) => {
      setFileStorageNames(fileManager.fileStorageNames);

      const { fileStorageName } = e.detail;

      setFileStorage((name) => {
        return name === fileStorageName ? fileManager.fileStorageName : name;
      });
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

  const handleClickConfirm = () => {
    setVisible(false);
  };

  if (!visible) {
    return null;
  }

  return (
    <div className={styles.initial_setup}>
      <div className={styles.background} onClick={handleClickConfirm}></div>
      <div className={styles.main}>
        <div className={styles.label}>{m.initial_notification_storage()}</div>

        <div className={styles.option}>
          <div className={styles.label}>{m.initial_storage_message()}</div>
          <Select
            options={chatStorageNames}
            value={chatStorage}
            onUpdate={handleChangeChatStorage}
          ></Select>
        </div>

        <div className={styles.option}>
          <div className={styles.label}>{m.initial_storage_file()}</div>
          <Select
            options={fileStorageNames}
            value={fileStorage}
            onUpdate={handleChangeFileStorage}
          ></Select>
        </div>

        <div className={styles.option}>
          <div className={styles.label}>
            {m.initial_notification_settings()}
          </div>
          <button className={styles.confirm} onClick={handleClickConfirm}>
            {m.initial_confirm()}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InitialSetup;
