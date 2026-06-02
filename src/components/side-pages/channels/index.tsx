import type React from "react";
import { useEffect, useState } from "react";
import type { Channel, ClientEvent } from "#/lib/client";
import { useClient } from "#/lib/client-context";
import styles from "./style.module.scss";

const Channels: React.FC = () => {
  const client = useClient();

  const [channels, SetChannels] = useState<Channel[]>(
    [...client.channels].reverse(),
  );

  useEffect(() => {
    const AppendedChannelHandler = (e: ClientEvent<"ChannelAppended">) => {
      const { channel } = e.detail;
      SetChannels((prevChannels) => [channel, ...prevChannels]);
    };

    const RemovedChannelHandler = (e: ClientEvent<"ChannelRemoved">) => {
      const { channel } = e.detail;
      SetChannels((prevChannels) => {
        const index = prevChannels.findIndex((c) => c.id === channel.id);
        if (index === -1) return prevChannels;
        const newChannels = [...prevChannels];
        newChannels.splice(index, 1);
        return newChannels;
      });
    };

    const ChannelStatusChangedHandler = (
      e: ClientEvent<"ChannelStatusChanged">,
    ) => {
      const { channel } = e.detail;
      SetChannels((prevChannels) => {
        const index = prevChannels.findIndex((c) => c.id === channel.id);
        if (index !== -1) {
          const newChannels = [...prevChannels];
          newChannels[index] = channel;
          return newChannels;
        }
        return prevChannels;
      });
    };

    const AppendedMessageHandler = (e: ClientEvent<"MessageAppended">) => {
      const { channel, message } = e.detail;

      switch (message.content.type) {
        case "TEXT":
        case "FILE": {
          SetChannels((prevChannels) => {
            const index = prevChannels.findIndex((c) => c.id === channel.id);
            if (index === -1) return prevChannels;
            const newChannels = [...prevChannels];
            newChannels.splice(index, 1);
            return [channel, ...newChannels];
          });
          return;
        }
      }
    };

    client.on("ChannelAppended", AppendedChannelHandler);
    client.on("ChannelRemoved", RemovedChannelHandler);
    client.on("ChannelStatusChanged", ChannelStatusChangedHandler);
    client.on("MessageAppended", AppendedMessageHandler);

    return () => {
      client.off("ChannelAppended", AppendedChannelHandler);
      client.off("ChannelRemoved", RemovedChannelHandler);
      client.off("ChannelStatusChanged", ChannelStatusChangedHandler);
      client.off("MessageAppended", AppendedMessageHandler);
    };
  }, [client]);

  const HandleFocusChannel = (e: React.MouseEvent<HTMLDivElement>) => {
    const element = e.currentTarget;
    const id = element.dataset.id;

    if (!id) return;

    client.setFocusChannel(id);
  };

  return (
    <div className={styles.channels}>
      {channels.map((channel) => (
        <div
          className={styles.channel}
          key={channel.id + channel.target.name}
          data-id={channel.id}
          onClick={HandleFocusChannel}
        >
          <div className={styles.channel_name}>
            {channel.target.name || channel.target.id}
          </div>
        </div>
      ))}
    </div>
  );
};

export default Channels;
