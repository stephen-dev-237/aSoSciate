# aSoSciate

**Team WeBuggers · Inceptrix 3.0 · Round 1**

[Watch or download the 90-second demo (720p MP4)](https://raw.githubusercontent.com/stephen-dev-237/aSoSciate/main/aSoSciate-Team-WeBuggers.mp4)

When the phones go silent, who still needs help?

Our Chennai flood simulation explores how emergency teams could use LoRa radios to distinguish between two situations. A radio that answers automatically still needs a human safety check. A radio that stops answering also needs a connection check.

The 90-second demo covers a medical request, relay delivery, operator acknowledgement and a radio outage. It closes with the proposed ESP32 terminal, estimated parts cost and hardware test plan. Physical range and battery life still need field testing.

## Run the simulation

Clone the repository or choose **Code → Download ZIP** and extract it. Open `aSoSciate.html` in Chrome or Edge. On Windows you can also double-click `Launch aSoSciate.cmd`.

To test a radio failure, open **Control room** and choose **Simulate LoRa outage for D**. Watch the station retry twice, then select **Restore D** to reconnect.

## Edit the project

Browse [Source](Source/) and open [Source/index.html](Source/index.html) locally to test changes. The standalone `aSoSciate.html` is a separate build and does not automatically reflect source edits.

See [Quick start](Quick%20start.txt) for controls and simulation details.
