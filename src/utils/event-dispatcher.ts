/**
 * Foundational Event Dispatcher for event-driven communication.
 */
class EventDispatcher<EventDefinitions extends Record<string, any>> {
  private events = new Map<
    keyof EventDefinitions,
    Set<(payload: any) => void>
  >();

  public on<EventName extends keyof EventDefinitions>(
    event: EventName,
    handler: (payload: EventDefinitions[EventName]) => void,
  ) {
    let handlers = this.events.get(event);
    if (!handlers) {
      handlers = new Set();
      this.events.set(event, handlers);
    }
    handlers.add(handler);
  }

  public off<EventName extends keyof EventDefinitions>(
    event: EventName,
    handler: (payload: EventDefinitions[EventName]) => void,
  ) {
    const handlers = this.events.get(event);
    if (!handlers) return;
    handlers.delete(handler);
    if (handlers.size === 0) {
      this.events.delete(event);
    }
  }

  protected emit<EventName extends keyof EventDefinitions>(
    event: EventName,
    value: EventDefinitions[EventName],
  ) {
    const handlers = this.events.get(event);
    if (!handlers) return;

    for (const handler of handlers.values()) {
      handler(value);
    }
  }

  public once<EventName extends keyof EventDefinitions>(
    event: EventName,
    handler: (payload: EventDefinitions[EventName]) => void,
  ) {
    const onceHandler = (payload: EventDefinitions[EventName]) => {
      this.off(event, onceHandler);
      handler(payload);
    };
    this.on(event, onceHandler);
  }

  public clear<EventName extends keyof EventDefinitions>(event?: EventName) {
    if (event) {
      this.events.delete(event);
    } else {
      this.events.clear();
    }
  }
}

export default EventDispatcher;
