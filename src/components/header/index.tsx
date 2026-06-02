import { Pencil } from "lucide-react";
import type React from "react";
import { useState } from "react";
import { useSidePages } from "#/components/side-pages";
import { useClient } from "#/lib/client-context";
import styles from "./style.module.scss";

const Header: React.FC = () => {
  const { profile } = useClient();
  const sidePages = useSidePages();
  const [clientName, setClientName] = useState(profile.clientName);
  const [clientNameEditing, setClientNameEditing] = useState(false);

  const handleSaveClientName = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") {
      return;
    }

    e.preventDefault();

    const { value } = e.currentTarget;
    if (value && value !== clientName) {
      profile.updateClientName(value);
      setClientName(value);
    }
    setClientNameEditing(false);
  };

  const handleClientNameEdit = () => {
    setClientNameEditing(true);
  };

  const handleSideOptions = () => {
    const history = sidePages.getHistory();
    const option = history.length > 0 ? history[0] : "connection";
    sidePages.set(option);
  };

  return (
    <div className={styles.header}>
      <div className={styles.option} onClick={handleSideOptions}>
        <img className={styles.option_icon} src="/favicon.ico" alt="icon" />
      </div>

      {clientNameEditing ? (
        <input
          type="text"
          className={styles.client_name_edit_input}
          placeholder={clientName}
          defaultValue={clientName}
          onKeyDown={handleSaveClientName}
          autoFocus
        />
      ) : (
        <>
          <div className={styles.client_name}>{clientName}</div>
          <div
            className={styles.client_name_edit}
            onClick={handleClientNameEdit}
          >
            <Pencil size={18} />
          </div>
        </>
      )}
    </div>
  );
};

export default Header;
