import type { ReactNode } from "react";
import EventDispatcher from "./event-dispatcher";

interface MessageButtonOptions {
  auto_remove?: boolean;
}

type MessageButtonEventDefinitions = {
  Clicked: { detail: Message };
};

export type MessageButtonEvent<T extends keyof MessageButtonEventDefinitions> =
  MessageButtonEventDefinitions[T];

export class MessageButton extends EventDispatcher<MessageButtonEventDefinitions> {
  public readonly text: string;
  private autoRemove: boolean = true;
  private _message?: Message;

  constructor(text: string, options?: MessageButtonOptions) {
    super();
    this.text = text;

    if (options && options.auto_remove !== undefined) {
      this.autoRemove = options.auto_remove;
    }

    this.click = this.click.bind(this);
  }

  public set message(message: Message) {
    this._message = message;
  }

  public click(): void {
    const autoRemove = this.autoRemove;
    const message = this._message;
    if (!message) return;

    this.emit("Clicked", { detail: message });

    if (autoRemove) {
      message.remove();
    }
  }
}

type MessageType = "NORMAL" | "ALERT" | "ERROR";

export interface MessageOptions {
  type: MessageType;
  content: ReactNode;
  buttons?: MessageButton[];
}

export class Message {
  public static Type = {
    NORMAL: "NORMAL",
    ALERT: "ALERT",
    ERROR: "ERROR",
  } as const;

  private static get CreateId(): string {
    return crypto.randomUUID();
  }

  private _type: MessageType;
  private _content: ReactNode;
  private _id: string = Message.CreateId;
  private _buttons: MessageButton[] = [];
  private _manager?: MessageManager;

  constructor({ type, content, buttons = [] }: MessageOptions) {
    this._type = type;
    this._content = content;
    this._buttons = buttons;

    buttons.forEach((button) => {
      button.message = this;
    });
  }

  public addButton(button: MessageButton): void {
    button.message = this;
    this._buttons.push(button);
  }

  public get hasButton(): boolean {
    return this._buttons.length > 0;
  }

  public get buttons(): MessageButton[] {
    return this._buttons;
  }

  public set manager(manager: MessageManager) {
    this._manager = manager;
  }

  public remove(): void {
    if (!this._manager || !this._id) return;
    this._manager.remove(this._id);
  }

  public get id(): string {
    return this._id;
  }

  public get type(): MessageType {
    return this._type;
  }

  public get content(): ReactNode {
    return this._content;
  }
}

type MessageManagerEventDefinitions = {
  MessagesChanged: { detail: Message[] };
};

export type MessageManagerEvent<
  T extends keyof MessageManagerEventDefinitions,
> = MessageManagerEventDefinitions[T];

export default class MessageManager extends EventDispatcher<MessageManagerEventDefinitions> {
  private _messages: Map<string, Message> = new Map();

  public append(message: Message): Message {
    message.manager = this;

    let autoRemove = 0;
    switch (message.type) {
      case Message.Type.ALERT:
        if (!message.hasButton) {
          const button = new MessageButton("");
          message.addButton(button);
        }
        break;
      case Message.Type.NORMAL:
        autoRemove = 3000;
        break;
      case Message.Type.ERROR:
        autoRemove = 5000;
        break;
    }

    this._messages.set(message.id, message);

    if (!message.hasButton && autoRemove !== 0) {
      setTimeout(() => this.remove(message.id), autoRemove);
    }

    this.emit("MessagesChanged", { detail: this.messages });

    return message;
  }

  public remove(messageId: string): void {
    if (this._messages.delete(messageId)) {
      this.emit("MessagesChanged", { detail: this.messages });
    }
  }

  public get messages(): Message[] {
    return Array.from(this._messages.values());
  }
}
