import { Link, Settings, Users } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import SidePages, {
  type SidePagesEvent,
  useSidePages,
} from "#/components/side-pages";
import { useClient } from "#/lib/client-context";
import * as m from "#/paraglide/messages.js";
import styles from "./style.module.scss";

const SideOptions: React.FC = () => {
  const client = useClient();
  const sidePages = useSidePages();
  const [channelNotify, setChannelNotify] = useState(false);
  const [sidePage, setSidePage] = useState<string>("");

  useEffect(() => {
    const pageChangedHandler = (e: SidePagesEvent<"PageChanged">) => {
      setSidePage(e.detail.name);
    };

    sidePages.on("PageChanged", pageChangedHandler);

    return () => {
      sidePages.off("PageChanged", pageChangedHandler);
    };
  }, [sidePages]);

  useEffect(() => {
    if (sidePage === "channels") {
      setChannelNotify(false);
      return;
    }

    const channelNotifyHandler = () => {
      setChannelNotify(true);
    };

    client.on("ChannelAppended", channelNotifyHandler);
    client.on("MessageAppended", channelNotifyHandler);

    return () => {
      client.off("ChannelAppended", channelNotifyHandler);
      client.off("MessageAppended", channelNotifyHandler);
    };
  }, [client, sidePage]);

  const handleSelectNone = () => {
    sidePages.set();
  };

  const handleSelectChannels = () => {
    setChannelNotify(false);
    sidePages.set(SidePages.PAGE_NAMES.CHANNELS);
  };

  const handleSelectConnection = () => {
    sidePages.set(SidePages.PAGE_NAMES.CONNECTION);
  };

  const handleSelectSettings = () => {
    sidePages.set(SidePages.PAGE_NAMES.SETTINGS);
  };

  return (
    <div className={styles.side_options} data-name={sidePage}>
      <div className={styles.side_option} onClick={handleSelectNone}>
        <div className={styles.side_option_icon}>
          <img src="./favicon.ico" alt="logo" />
        </div>
      </div>

      <div
        className={styles.side_option}
        data-alt={m.side_option_channels()}
        data-notify={channelNotify}
        onClick={handleSelectChannels}
      >
        <div className={styles.side_option_icon}>
          <Users size={24} />
        </div>
      </div>

      <div
        className={styles.side_option}
        data-alt={m.side_option_connection()}
        onClick={handleSelectConnection}
      >
        <div className={styles.side_option_icon}>
          <Link size={24} />
        </div>
      </div>

      <div
        className={styles.side_option}
        data-alt={m.side_option_settings()}
        onClick={handleSelectSettings}
      >
        <div className={styles.side_option_icon}>
          <Settings size={24} />
        </div>
      </div>
    </div>
  );
};

export default SideOptions;
