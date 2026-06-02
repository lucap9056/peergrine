import type { DataConnection } from "peerjs";

type UserConnectionState = "online" | "offline" | "unknown";

export interface FileConnectionMetadata {
  fileId: string;
  index?: number;
}

export interface FileDataConnection extends DataConnection {
  metadata: FileConnectionMetadata;
}

export default class User {
  public static readonly ConnectionState = {
    ONLINE: "online",
    OFFLINE: "offline",
    UNKNOWN: "unknown",
  } as const;

  private _id: string;
  private _name: string;
  private _state: UserConnectionState = User.ConnectionState.UNKNOWN;
  private _messageConnection?: DataConnection;

  constructor(id: string) {
    this._id = id;
    this._name = id.substring(0, 8);
  }

  public get id(): string {
    return this._id;
  }

  public get name(): string {
    return this._name;
  }

  public get state(): UserConnectionState {
    return this._state;
  }

  public get messageConnection(): DataConnection | undefined {
    const connection = this._messageConnection;
    if (connection?.open) {
      return connection;
    }
    return undefined;
  }

  public setMessageConnection(connection: DataConnection) {
    this._messageConnection = connection;
  }

  public setName(name: string) {
    this._name = name;
  }

  public setState(state: UserConnectionState) {
    this._state = state;
  }
}
