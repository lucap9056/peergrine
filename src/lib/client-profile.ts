import EventDispatcher from "#/utils/event-dispatcher";
import type Authorization from "./authorization";

type EventDefinitions = {
  ClientNameChanged: { detail: { name: string } };
};

export type ClientProfileEvent<T extends keyof EventDefinitions> = EventDefinitions[T];

export default class ClientProfile extends EventDispatcher<EventDefinitions> {
  private auth: Authorization;
  private name: string;

  constructor(authorization: Authorization) {
    super();
    this.auth = authorization;
    this.name = authorization.userID.substring(0, 8);
  }

  public get clientId(): string {
    return this.auth.userID;
  }

  public get clientName(): string {
    return this.name;
  }

  public get secretKey(): string {
    return this.auth.crypto.exportSecretKey;
  }

  public updateClientName(name: string): void {
    this.name = name;
    this.emit("ClientNameChanged", { detail: { name } });
  }
}
