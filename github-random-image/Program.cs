using System.Security.Cryptography;
using SkiaSharp;

if (args.Length < 2)
{
    Console.WriteLine("GitHub Identicon Generator");
    Console.WriteLine();
    Console.WriteLine("Usage:");
    Console.WriteLine("  github-random-image <text> <output-path> [--triangle]");
    Console.WriteLine();
    Console.WriteLine("Arguments:");
    Console.WriteLine("  <text>          Input string to generate identicon");
    Console.WriteLine("  <output-path>   Output PNG file path");
    Console.WriteLine("  --triangle, -t  Use triangle mode (default: square)");
    Console.WriteLine();
    Console.WriteLine("Examples:");
    Console.WriteLine("  github-random-image hello avatar.png");
    Console.WriteLine("  github-random-image \"my name\" D:\\pics\\out.png");
    Console.WriteLine("  github-random-image hello avatar.png --triangle");
    return 1;
}

var text = args[0];
var outputPath = args[1];
var triangle = args.Length > 2 && args[2] is "--triangle" or "-t";

const int Size = 420;
const int Grid = 5;
const int Half = 3;
const int Cell = 70;
const int Margin = Cell / 2;
var bg = new SKColor(240, 240, 240);

var hash = SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(text));

var hue = Map(BitsToInt(GetBits(hash, 0, 12)), 0, 4095, 0, 360);
var sat = Map(BitsToInt(GetBits(hash, 12, 8)), 0, 255, 45, 65);
var lit = Map(BitsToInt(GetBits(hash, 20, 8)), 0, 255, 55, 75);
var fg = HslToColor(hue, sat, lit);

var bitsPerCell = triangle ? 2 : 1;
var gridBits = GetBits(hash, 40, Grid * Half * bitsPerCell);
var grid = new int[Grid, Grid];
for (int row = 0; row < Grid; row++)
{
    for (int col = 0; col < Half; col++)
    {
        var idx = (row * Half + col) * bitsPerCell;
        int val;
        if (triangle)
            val = (gridBits[idx] << 1) | gridBits[idx + 1];
        else
            val = gridBits[idx];
        grid[row, col] = val;
        grid[row, Grid - 1 - col] = val;
    }
}

using var surface = SKSurface.Create(new SKImageInfo(Size, Size));
var canvas = surface.Canvas;
canvas.Clear(bg);

using var paint = new SKPaint { IsAntialias = true, Style = SKPaintStyle.Fill };
for (int row = 0; row < Grid; row++)
{
    for (int col = 0; col < Grid; col++)
    {
        var val = grid[row, col];
        if (val == 0) continue;
        var x = Margin + col * Cell;
        var y = Margin + row * Cell;
        paint.Color = fg;

        if (!triangle || val == 1)
        {
            canvas.DrawRoundRect(new SKRoundRect(new SKRect(x, y, x + Cell, y + Cell), 4), paint);
        }
        else if (val == 2)
        {
            using var path = new SKPath();
            path.MoveTo(x, y + Cell);
            path.LineTo(x + Cell, y);
            path.LineTo(x + Cell, y + Cell);
            path.Close();
            canvas.DrawPath(path, paint);
        }
        else
        {
            using var path = new SKPath();
            path.MoveTo(x, y);
            path.LineTo(x + Cell, y + Cell);
            path.LineTo(x, y + Cell);
            path.Close();
            canvas.DrawPath(path, paint);
        }
    }
}

using var image = surface.Snapshot();
using var encoded = image.Encode(SKEncodedImageFormat.Png, 100);
using var fs = File.OpenWrite(outputPath);
encoded.SaveTo(fs);

Console.WriteLine($"Saved: {outputPath}");
return 0;

static int[] GetBits(byte[] hash, int start, int count)
{
    var result = new int[count];
    for (int i = 0; i < count; i++)
    {
        int byteIdx = (start + i) / 8;
        int bitIdx = 7 - (start + i) % 8;
        result[i] = (hash[byteIdx] >> bitIdx) & 1;
    }
    return result;
}

static int BitsToInt(int[] bits)
{
    int result = 0;
    foreach (var b in bits) result = (result << 1) | b;
    return result;
}

static double Map(int value, int inMin, int inMax, double outMin, double outMax)
{
    return outMin + (double)(value - inMin) * (outMax - outMin) / (inMax - inMin);
}

static SKColor HslToColor(double h, double s, double l)
{
    s /= 100;
    l /= 100;
    double k(int n) => (n + h / 30) % 12;
    double a = s * Math.Min(l, 1 - l);
    double f(int n) => l - a * Math.Max(-1, Math.Min(k(n) - 3, Math.Min(9 - k(n), 1)));
    return new SKColor(
        (byte)Math.Round(f(0) * 255),
        (byte)Math.Round(f(8) * 255),
        (byte)Math.Round(f(4) * 255));
}
