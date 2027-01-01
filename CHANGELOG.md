# Changelog

## [0.7.0](https://github.com/filamend/filamend/compare/v0.6.1...v0.7.0) (2027-01-01)


### Features

* a diagnosis is gone when the page closes, so save it as one HTML file ([#164](https://github.com/filamend/filamend/issues/164)) ([3791c34](https://github.com/filamend/filamend/commit/3791c34690b4b4ffc71d38b91b488e68ca1a183d))
* a failed print gets an answer when retraction, overhang fan, elephant foot or chamber is set below stock ([#165](https://github.com/filamend/filamend/issues/165)) ([95f93dd](https://github.com/filamend/filamend/commit/95f93ddf2d06bd8aecf014eb1e86f23da591a73d))
* after a failed print, pick the defect on the check and get one setting to change ([#163](https://github.com/filamend/filamend/issues/163)) ([9d3af57](https://github.com/filamend/filamend/commit/9d3af5725f739e2d6333b79ce45c56382edb15a7))
* finer print presets for the 0.4 nozzle: 0.08 and 0.12 High Quality, 0.16 Default ([#159](https://github.com/filamend/filamend/issues/159)) ([d8430e8](https://github.com/filamend/filamend/commit/d8430e8d57ed09c6cbf4b58ba69f36503996ff66))


### Bug fixes

* **check:** three diagnosis sources did not say what their card claims ([#167](https://github.com/filamend/filamend/issues/167)) ([a37495c](https://github.com/filamend/filamend/commit/a37495c3783f4f2536fc5999fad70740efe22825))

## [0.6.1](https://github.com/filamend/filamend/compare/v0.6.0...v0.6.1) (2026-12-31)


### Bug fixes

* a lower ASA fan, each filament's own diameter in the sliced file check, and the batch removal of presets ([#157](https://github.com/filamend/filamend/issues/157)) ([9e5b21a](https://github.com/filamend/filamend/commit/9e5b21a7ed669b4d5226b756d6cac716f0b26802))

## [0.6.0](https://github.com/filamend/filamend/compare/v0.5.2...v0.6.0) (2026-12-26)


### Features

* **profiles:** print presets Draft, Default, High Quality and Strong ([#148](https://github.com/filamend/filamend/issues/148)) ([3c3128b](https://github.com/filamend/filamend/commit/3c3128be69ec8d8f1dec4ddf6af2ec9322b1b3be))
* **site:** check a sliced file before printing ([#145](https://github.com/filamend/filamend/issues/145)) ([ce8c7f7](https://github.com/filamend/filamend/commit/ce8c7f77dab15aeb79d0f64689d97e0dd5164b9e))
* **site:** choose a print preset for a model before slicing ([#149](https://github.com/filamend/filamend/issues/149)) ([0cd9e35](https://github.com/filamend/filamend/commit/0cd9e35d2767b25de1fe7e3a79a9633b722072a1))
* **site:** tune a filament and keep a log of the results ([#147](https://github.com/filamend/filamend/issues/147)) ([4d633ec](https://github.com/filamend/filamend/commit/4d633ecb09528d29fb5a680461f436ecb6061ee3))

## [0.5.2](https://github.com/filamend/filamend/compare/v0.5.1...v0.5.2) (2026-12-26)


### Documentation

* fail the site build on broken links ([#143](https://github.com/filamend/filamend/issues/143)) ([279b672](https://github.com/filamend/filamend/commit/279b6727930d976e7fdb730fe29bcc2b9207e3e5))

## [0.5.1](https://github.com/filamend/filamend/compare/v0.5.0...v0.5.1) (2026-12-26)


### Bug fixes

* **install:** an interrupted install keeps its saved copies; git calls time out ([#129](https://github.com/filamend/filamend/issues/129)) ([8444e87](https://github.com/filamend/filamend/commit/8444e87db1205a78bb6d08bf7febeb04b5e1698d))
* **profiles:** correct preset values and replace MM-Support with a how-to ([#141](https://github.com/filamend/filamend/issues/141)) ([3551add](https://github.com/filamend/filamend/commit/3551add129dcbfc3ce743a759aed0f8c6bedc0eb))
* **site:** update parse5 and semver to patched versions ([#133](https://github.com/filamend/filamend/issues/133)) ([1ef8488](https://github.com/filamend/filamend/commit/1ef84880373df165a40c1f7dc2168a585c143d4d))


### Documentation

* a leaner AGENTS.md ([#139](https://github.com/filamend/filamend/issues/139)) ([76a17bf](https://github.com/filamend/filamend/commit/76a17bf29c5bdabc98be9a2d7919dae8247cabb9))
* the gates no longer run typos ([#127](https://github.com/filamend/filamend/issues/127)) ([999b35e](https://github.com/filamend/filamend/commit/999b35e71b6661cc326348ee6ead433b48f78eae))

## [0.5.0](https://github.com/filamend/filamend/compare/v0.4.1...v0.5.0) (2026-12-21)


### Features

* slow Strong infill to 8000 mm/s2, Anycubic ASA plate 100 C, pin Bambu Studio 02.09.02.65 ([#122](https://github.com/filamend/filamend/issues/122)) ([cabd17f](https://github.com/filamend/filamend/commit/cabd17fdf3eb31cf7677d1b4e75a81a35a95094e))

## [0.4.1](https://github.com/filamend/filamend/compare/v0.4.0...v0.4.1) (2026-12-13)


### Bug fixes

* **devcontainer:** install pnpm pinned by hash ([#97](https://github.com/filamend/filamend/issues/97)) ([936b705](https://github.com/filamend/filamend/commit/936b70537f0e1dec8c89a0aeff69e3bd400f6bc9))
* **site:** override css-what to 8.1.0 for security alerts ([#90](https://github.com/filamend/filamend/issues/90)) ([76814fd](https://github.com/filamend/filamend/commit/76814fd704f54050bcf54d5a58df7b9e47fac6cc))

## [0.4.0](https://github.com/filamend/filamend/compare/v0.3.0...v0.4.0) (2026-12-09)


### Features

* **experiments:** E2 kit with cases, arms and blind scoring for gate G0 ([#80](https://github.com/filamend/filamend/issues/80)) ([9f0d8eb](https://github.com/filamend/filamend/commit/9f0d8eb15736d972ecd2fb5ff51f464c88486cf0))


### Bug fixes

* **release:** attach the release files to a draft, then publish it ([#81](https://github.com/filamend/filamend/issues/81)) ([e59170d](https://github.com/filamend/filamend/commit/e59170d2f60bd9ebd3d8352938d9a030ced3de4c))

## [0.3.0](https://github.com/filamend/filamend/compare/v0.2.0...v0.3.0) (2026-12-07)


### ⚠ BREAKING CHANGES

* validate the config and the lock with pydantic at load ([#31](https://github.com/filamend/filamend/issues/31))
* license under MIT ([#25](https://github.com/filamend/filamend/issues/25))

### Features

* Filamend logo ([#49](https://github.com/filamend/filamend/issues/49)) ([cb9502e](https://github.com/filamend/filamend/commit/cb9502e2a6fee53bfb79fe4981262f2a37c6de72))
* **site:** show the repository widget with stars in the navbar ([#28](https://github.com/filamend/filamend/issues/28)) ([723a11a](https://github.com/filamend/filamend/commit/723a11aecadccbf0583d09f2c011dce6a252957f))
* validate the config and the lock with pydantic at load ([#31](https://github.com/filamend/filamend/issues/31)) ([c2b9f76](https://github.com/filamend/filamend/commit/c2b9f7681a3af07e0251cebc17524314a7ce14c3))


### Bug fixes

* cedarloom.json in the current format ([#69](https://github.com/filamend/filamend/issues/69)) ([e489cb9](https://github.com/filamend/filamend/commit/e489cb93c75c42c2de80276af975341adec2511c))
* **site:** override uuid to 11.1.1 for a security alert ([#77](https://github.com/filamend/filamend/issues/77)) ([de60ce5](https://github.com/filamend/filamend/commit/de60ce5ca029214dec4b4caf3179f612b96db986))
* **site:** override websocket-driver to 0.8.3 for security alerts ([#54](https://github.com/filamend/filamend/issues/54)) ([372b9d5](https://github.com/filamend/filamend/commit/372b9d5de92a19d1ebe9dcdb767788204edcaad8))


### Documentation

* complete the agent commands, add risky paths, use one owner slug ([#21](https://github.com/filamend/filamend/issues/21)) ([19c7518](https://github.com/filamend/filamend/commit/19c7518cdec0a0e7fdf15e5add34ccb883762dc5))
* explain multi-material support ([#55](https://github.com/filamend/filamend/issues/55)) ([b174cc4](https://github.com/filamend/filamend/commit/b174cc4f3eff0ecd919baf66bb79f709b6d323b4))
* issue forms with a plain-language first field ([#27](https://github.com/filamend/filamend/issues/27)) ([e63ba0d](https://github.com/filamend/filamend/commit/e63ba0dbd9ba00a40efe688902e4f733ceed9569))
* **profiles:** record how filament temperatures fit the H3C stock speeds ([#64](https://github.com/filamend/filamend/issues/64)) ([aaff779](https://github.com/filamend/filamend/commit/aaff779c98e8d3606d9f82e9fd40babd939c11bd))
* **profiles:** warn that MM-Support needs a second filament ([#62](https://github.com/filamend/filamend/issues/62)) ([0c52f89](https://github.com/filamend/filamend/commit/0c52f89bc04454095eb826323499eccaa82b44d1))


### Chores

* license under MIT ([#25](https://github.com/filamend/filamend/issues/25)) ([22610f1](https://github.com/filamend/filamend/commit/22610f17d72155f02aa800169da079aa8c8358e6))
