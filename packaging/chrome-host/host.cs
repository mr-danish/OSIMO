// Opensky page reader relay. Chrome (or Edge) starts this program for the
// Opensky page reader extension and talks to it on standard input and output:
// each message is a 4-byte length and then JSON. It passes each message on, one
// line each, to the running Opensky app over a local named pipe, and passes
// Opensky's answers back. It reads nothing else, keeps nothing, and stops when
// Chrome closes its input. Opensky writes the pipe name and a one-time key to
// %LOCALAPPDATA%\Opensky\chrome\bridge.json each time it starts.
using System;
using System.IO;
using System.IO.Pipes;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

[assembly: AssemblyTitle("Opensky page reader relay")]
[assembly: AssemblyProduct("Opensky")]
[assembly: AssemblyVersion("1.0.0.0")]

public static class Relay {
  static readonly object outputLock = new object();
  static Stream output;
  static NamedPipeClientStream pipe;
  static StreamWriter toApp;
  static readonly object pipeLock = new object();

  static string Folder() {
    var local = Environment.GetEnvironmentVariable("LOCALAPPDATA") ?? "";
    return Path.Combine(local, "Opensky", "chrome");
  }

  static void Log(string text) {
    try {
      File.AppendAllText(Path.Combine(Folder(), "relay.log"),
        DateTime.UtcNow.ToString("o") + " " + text + Environment.NewLine);
    } catch (Exception) {}
  }

  static void ToChrome(string json) {
    var body = Encoding.UTF8.GetBytes(json);
    var head = BitConverter.GetBytes(body.Length);
    lock (outputLock) {
      output.Write(head, 0, 4);
      output.Write(body, 0, body.Length);
      output.Flush();
    }
  }

  // Connects to Opensky, again and again while Chrome keeps this running.
  static void Connect() {
    while (true) {
      try {
        var info = File.ReadAllText(Path.Combine(Folder(), "bridge.json"));
        var name = Regex.Match(info, "\"name\"\\s*:\\s*\"([A-Za-z0-9-]+)\"").Groups[1].Value;
        var token = Regex.Match(info, "\"token\"\\s*:\\s*\"([a-f0-9]+)\"").Groups[1].Value;
        if (name.Length == 0 || token.Length == 0) throw new InvalidDataException("bridge.json");
        var client = new NamedPipeClientStream(".", name, PipeDirection.InOut, PipeOptions.Asynchronous);
        client.Connect(2000);
        var writer = new StreamWriter(client, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
        writer.WriteLine("{\"hello\":\"" + token + "\"}");
        lock (pipeLock) { pipe = client; toApp = writer; }
        Log("connected to Opensky");
        ToChrome("{\"relay\":\"connected\"}");
        var reader = new StreamReader(client, new UTF8Encoding(false));
        string line;
        while ((line = reader.ReadLine()) != null)
          if (line.Length > 0) ToChrome(line);
        Log("Opensky closed the connection");
      } catch (Exception e) {
        Log("waiting for Opensky: " + e.GetType().Name);
      }
      lock (pipeLock) { pipe = null; toApp = null; }
      try { ToChrome("{\"relay\":\"waiting\"}"); } catch (Exception) { Environment.Exit(0); }
      Thread.Sleep(2000);
    }
  }

  static byte[] ReadExactly(Stream input, int count) {
    var buffer = new byte[count];
    int done = 0;
    while (done < count) {
      int read = input.Read(buffer, done, count - done);
      if (read <= 0) return null;
      done += read;
    }
    return buffer;
  }

  public static int Main() {
    output = Console.OpenStandardOutput();
    var input = Console.OpenStandardInput();
    try { Directory.CreateDirectory(Folder()); } catch (Exception) {}
    Log("started by the browser");
    new Thread(Connect) { IsBackground = true }.Start();
    while (true) {
      var head = ReadExactly(input, 4);
      if (head == null) break;
      int size = BitConverter.ToInt32(head, 0);
      if (size <= 0 || size > 4 * 1024 * 1024) break;
      var body = ReadExactly(input, size);
      if (body == null) break;
      var json = Encoding.UTF8.GetString(body).Replace("\r", "").Replace("\n", " ");
      lock (pipeLock) {
        if (toApp != null) {
          try { toApp.WriteLine(json); } catch (Exception) {}
        } else if (json.Contains("\"type\":\"ping\"") || json.Contains("\"id\"")) {
          // Opensky isn't there, so nothing can answer. Say so at once.
          var id = Regex.Match(json, "\"id\"\\s*:\\s*(\\d+)").Groups[1].Value;
          if (id.Length > 0) ToChrome("{\"id\":" + id + ",\"error\":\"no-app\"}");
        }
      }
    }
    Log("the browser closed the relay");
    return 0;
  }
}
