import type ClientProfile from "#/lib/client-profile";
import type User from "./user";

export default class Channel {
  public id: string;
  public target: User;

  public static readonly generateId = (
    clientId: string,
    targetId: string,
  ): string => {
    return [clientId, targetId].sort().join("-");
  };

  constructor(client: ClientProfile, target: User) {
    this.id = Channel.generateId(client.clientId, target.id);
    this.target = target;
  }
}
