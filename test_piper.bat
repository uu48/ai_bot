chcp 1251 >NULL
echo Привет, проверка звука! | bin\piper\piper.exe --model models\tts\ru_RU-dmitri-medium.onnx --output_file test.wav && start test.wav

pause