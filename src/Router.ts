import { computed, signal, type ReadonlySignal } from "@preact/signals-core";
import type { History } from "history";
import { Link } from "./Link";
import { matchPath } from "./matchPath";
import type { PathMatch } from "./types";

/**
 * A reactive client-side router that wraps a History object and exposes
 * signal-based access to the current location, URL, and route matching state.
 *
 * This class provides:
 * - Reactive signals for location, URL, and search parameters
 * - Push and replace navigation methods
 * - Computed match signals for route path matching with param awareness
 * - Search param manipulation with support for merging and array serialization
 * - Lifecycle management via `dispose()`
 *
 * Designed for integration with signal-based UI frameworks, enabling fine-grained
 * reactivity to routing state without manual subscriptions or polling.
 */
export class Router {
  /**
   * Initializes the Router with a given History instance.
   * Sets up reactive signals for location and URL, and subscribes to history updates.
   *
   * This constructor enables reactive routing state that updates automatically
   * when navigation occurs via push/replace or browser history events.
   *
   * @param history - A History instance used to drive navigation and listen for changes.
   */
  constructor(history: History) {
    this._history = history;
    this._location = signal(this._history.location);
    this._url = computed(
      () =>
        new URL(
          window.location.origin +
            this._location.value.pathname +
            this._location.value.search
        )
    );

    this.unsub = this._history.listen(({ location }) => {
      this._location.value = location;
    });
  }

  protected _history;
  protected _location;
  protected _url;
  protected unsub: Function | undefined;

  /**
   * Returns the underlying History instance used for navigation and event listening.
   * Useful for direct access to push/replace methods or history inspection.
   */
  get history() {
    return this._history;
  }

  /**
   * Returns a reactive signal representing the current location object.
   * Updates automatically when navigation occurs.
   */
  get location() {
    return this._location;
  }

  /**
   * Returns a computed signal representing the full URL of the current location.
   * Includes origin, pathname, and search string. Reacts to location changes.
   */
  get url() {
    return this._url;
  }

  /**
   * Navigates to a new path by pushing a new entry onto the history stack.
   * Triggers a location change and preserves the previous entry for back navigation.
   *
   * @param path - The target path to navigate to.
   * @param state - Optional state object to associate with the new history entry.
   */
  push(path: string, state?: any) {
    this._history.push(path, state);
  }

  /**
   * Navigates to a new path by replacing the current history entry.
   * Does not preserve the previous entry, effectively overwriting it.
   *
   * @param path - The target path to navigate to.
   * @param state - Optional state object to associate with the replaced entry.
   */
  replace(path: string, state?: any) {
    this._history.replace(path, state);
  }

  /**
   * Updates the search (query) parameters of the current location.
   * Accepts either a full replacement object or a setter function to merge/update selectively.
   * Array values are serialized as comma-separated strings.
   *
   * @param input - Either:
   *   - An object of key-value pairs to set (replaces all existing params), or
   *   - A function that receives the current query params as a plain object and returns a new object.
   *     Keys with `null` or `undefined` are omitted.
   * @param state - Optional history state to associate with the update.
   */
  setSearchParams(
    input: SearchParams | ((current: Record<string, string>) => SearchParams),
    state?: any
  ) {
    const { pathname, search } = this.location.peek();
    const currentParams = Object.fromEntries(
      new URLSearchParams(search).entries()
    );

    const nextParams =
      typeof input === "function" ? input(currentParams) : input;

    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(nextParams)) {
      if (value === null || value === undefined) continue;

      if (Array.isArray(value)) {
        searchParams.set(key, value.map(String).join(","));
      } else {
        searchParams.set(key, String(value));
      }
    }

    const newPath = `${pathname}?${searchParams.toString()}`;
    this._history.replace(newPath, state);
  }

  /**
   * Computes a reactive match signal for the given route path.
   * Returns a ReadonlySignal containing a PathMatch object if the current location matches the path exactly,
   * or `null` if no match is found. Reacts to changes in pathname and extracted params.
   *
   * @param path - The route path to match against the current location.
   * @returns A ReadonlySignal of `PathMatch<Params>` or `null` if no match is found.
   */
  computedMatch<Params extends Record<string, any>>(
    path: string
  ): ReadonlySignal<PathMatch<Params> | null> {
    let prevPathname: string | null = null;
    let prevParams: Params | null = null;
    let prevMatch: PathMatch<Params> | null = null;

    return computed(() => {
      const pathname = this._location.value.pathname;

      const nextMatch = matchPath<Params>(pathname, path);

      if (!nextMatch) {
        prevPathname = null;
        prevParams = null;
        prevMatch = null;
        return null;
      }

      const nextParams = nextMatch.params as Params;

      const pathnameUnchanged = prevPathname === pathname;
      const paramsUnchanged =
        prevParams &&
        Object.keys(nextParams).length === Object.keys(prevParams).length &&
        Object.entries(nextParams).every(
          ([key, value]) => prevParams![key] === value
        );

      if (pathnameUnchanged && paramsUnchanged && prevMatch) {
        return prevMatch;
      }

      prevPathname = pathname;
      prevParams = nextParams;
      prevMatch = nextMatch;

      return nextMatch;
    });
  }

  /**
   * Computes a reactive boolean signal indicating whether the current location
   * matches the given path exactly.
   *
   * The signal updates automatically when the router's location changes.
   *
   * @param path - The route path to match against the current location.
   * @returns A ReadonlySignal<boolean> that is `true` if the path matches, otherwise `false`.
   */
  computedIsMatch(path: string): ReadonlySignal<boolean> {
    return computed(() => {
      return !!this.computedMatch(path).value;
    });
  }

  /**
   * Computes a reactive signal for the current search (query) parameters.
   * Updates only when the search string of the location changes.
   *
   * @returns A ReadonlySignal<URLSearchParams> representing the current query parameters.
   */
  computedSearchParams(): ReadonlySignal<URLSearchParams> {
    let prevSearch = "";
    let prevParams: URLSearchParams | null = null;

    return computed(() => {
      const search = this._location.value.search;

      if (search === prevSearch && prevParams) return prevParams;

      prevSearch = search;
      prevParams = new URLSearchParams(search);

      return prevParams;
    });
  }

  /**
   * Creates a Link instance bound to this router and the specified path.
   * Useful for declarative navigation in UI components.
   *
   * @param path - The target path to link to.
   * @param replace - If true, navigation will replace the current history entry instead of pushing a new one.
   * @param state - Optional history state to associate with the navigation.
   * @returns A Link object configured for the given path and navigation behavior.
   */
  link(path: string, replace = false, state?: any) {
    return new Link(this, path, replace, state);
  }

  /**
   * Cleans up the router by unsubscribing from history updates.
   * Should be called when the router is no longer needed to prevent memory leaks.
   *
   * This disables reactive location tracking and releases the history listener.
   */
  dispose() {
    this.unsub?.();
    this.unsub = undefined;
  }
}

export type SearchParams = Record<
  string,
  string | number | boolean | (string | number | boolean)[] | null | undefined
>;
