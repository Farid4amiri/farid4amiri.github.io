const PAGE = `<html>
<body bgcolor="yellow">

<h1>Welcome to my website!!!</h1>
<p>You are visitor number <b id="n">0</b></p>

<button onclick="visit()">Click me</button>
<button onclick="hello()">Say hello</button>

<script>
var n = 0;
var colors = ["yellow", "cyan", "lime", "pink"];

function visit() {
  n = n + 1;
  document.getElementById("n").innerHTML = n;
  document.body.bgColor = colors[n % 4];
}

function hello() {
  alert("hello world!");
}
</script>

</body>
</html>
`;

export function mountFirstPage({ source, result, run, undo }) {
  // The frame is sandboxed: whatever is typed here can't touch this site.
  const show = () => { result.srcdoc = source.value; };
  source.value = PAGE;
  run.addEventListener('click', show);
  undo.addEventListener('click', () => { source.value = PAGE; show(); });
  source.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) show(); });
  show();
}
