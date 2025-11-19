import asyncio
import json
import sounddevice as sd
import numpy as np
from vosk import Model, KaldiRecognizer
import websockets
from queue import Queue

# ------------------------
#  LOAD VOSK MODEL
# ------------------------
model = Model("models/vosk-model-small-en-us-0.15")
recognizer = KaldiRecognizer(model, 16000)

audio_queue = Queue()
connected_clients = set()


# ------------------------
#  SEND TO WEBSOCKET CLIENTS
# ------------------------
async def broadcast(text):
    tasks = [asyncio.create_task(c.send(text)) for c in connected_clients]
    if tasks:
        await asyncio.gather(*tasks, return_exceptions=True)


# ------------------------
#  AUDIO CALLBACK
# ------------------------
def audio_callback(indata, frames, time, status):
    # print("Audio chunk:", frames)  # DEBUG - confirms mic working
    pcm_data = (indata * 32767).astype(np.int16).tobytes()
    audio_queue.put(pcm_data)


# ------------------------
#  PROCESS AUDIO
# ------------------------
async def process_audio():
    print("Waiting for audio...")
    while True:
        data = await asyncio.to_thread(audio_queue.get)
        # print("Processing chunk:", len(data))

        if recognizer.AcceptWaveform(data):
            result = json.loads(recognizer.Result())
            text = result.get("text", "")
            if text.strip():
                print("FULL:", text)
                await broadcast(text)
        else:
            partial = json.loads(recognizer.PartialResult())
            text = partial.get("partial", "")
            if text.strip():
                print("PARTIAL:", text)
                await broadcast(text)


# ------------------------
#  WEBSOCKET HANDLER
# ------------------------
async def websocket_handler(websocket):
    connected_clients.add(websocket)
    try:
        await websocket.wait_closed()
    finally:
        connected_clients.remove(websocket)


# ------------------------
#  MAIN
# ------------------------
async def main():
    print("Starting microphone...")

    stream = sd.InputStream(
        samplerate=16000,
        channels=1,
        dtype="float32",
        callback=audio_callback
    )
    stream.start()

    print("WebSocket running on ws://localhost:8000")

    # FIXED: websockets.serve must be AWAITED, not wrapped in create_task

    server = await websockets.serve(
    lambda ws: websocket_handler(ws),
    "192.168.1.73",
    8000
)
    # server = await websockets.serve(websocket_handler, "192.168.1.73", 8000)

    await process_audio()  # run speech recognition forever


asyncio.run(main())
