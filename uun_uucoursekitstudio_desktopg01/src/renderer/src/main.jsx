import "./studioUi.jsx"; // the settings of the shared window (@uun/uustudio-ui) before anything reads them
import React from "react";
import { Utils } from "uu5g05";
import App from "./App.jsx";
import LogoRender from "./LogoRender.jsx";

const m = /^#logo-render=(.+)$/.exec(location.hash);
if (m) {
  const { logo, types } = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")))));
  Utils.Dom.render(<LogoRender logo={logo} types={types} />, document.getElementById("uu5"));
} else Utils.Dom.render(<App />, document.getElementById("uu5"));
