import { AnchorElement } from "@neptune3d/dom";
import type { Router } from "./Router";

/**
 * A declarative navigation element that wraps an <a> tag and integrates with the Router.
 *
 * This class creates a clickable anchor that intercepts default navigation behavior
 * and delegates routing to the provided Router instance. It supports both push and replace
 * navigation modes and allows optional history state to be passed.
 *
 * Designed for use in reactive UI frameworks where navigation should be controlled
 * programmatically without triggering full page reloads.
 */
export class Link extends AnchorElement {
  constructor(router: Router, path: string, replace = false, state?: any) {
    super();

    this.href(path).on("click", (e) => {
      e.preventDefault();

      replace ? router.replace(path, state) : router.push(path, state);
    });
  }
}
